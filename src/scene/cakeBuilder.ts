import * as THREE from 'three';
import type { CakeDesignId, CandleCount } from './types';
import { createLiquidWaxPoolMaterial } from './fireyCore';
import type { ProceduralTextureSet } from './textures';

export interface CandleEntry {
  index: number;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  tipWorldPos: THREE.Vector3;
  waxMaterial: THREE.MeshStandardMaterial;
  emberMaterial: THREE.MeshStandardMaterial;
  emberMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  hoverRing: THREE.Mesh;
  waxPoolMesh: THREE.Mesh;
  waxPoolControl: ReturnType<typeof createLiquidWaxPoolMaterial>;
  phase: number;
  flameHeight: number;
  flameWidth: number;
  state: 'unlit' | 'igniting' | 'lit' | 'extinguishing';
  power: number;
  emberGlow: number;
  leanX: number;
  leanZ: number;
  gustX: number;
  gustZ: number;
  flickerSeed: number;
}

export interface CakeAssembly {
  root: THREE.Group;
  candleRingGroup: THREE.Group;
  candles: CandleEntry[];
  setDesign: (design: CakeDesignId) => void;
  rebuildCandles: (count: CandleCount) => CandleEntry[];
  getSantaHitMesh: () => THREE.Mesh | null;
  setSantaDancing: (dancing: boolean) => void;
  updateCandleVisuals: (
    time: number,
    dt: number,
    camera: THREE.Camera,
    windX: number,
    windZ: number,
    hoveredIndex: number,
    matchLit: boolean
  ) => void;
  dispose: () => void;
}

/**
 * Computes exact surface height of each cake design so candles and toppers sit flush.
 */
function surfaceHeightAt(design: CakeDesignId, r: number): number {
  const standTopY = 0.625;
  if (design === 'gustavus' || design === 'daisy') {
    const maxR = 1.48;
    const t = Math.min(1, r / maxR);
    // Authentic smooth-shouldered Swedish dome profile
    return standTopY + 1.02 * Math.pow(Math.max(0.02, 1 - Math.pow(t, 3.0)), 0.62);
  }
  if (design === 'bear') {
    // Double-deck: outer ledge (candles) at 1.37, upper deck (tree/bear) at 2.05
    return r >= 1.02 ? standTopY + 0.745 : standTopY + 1.425;
  }
  // gingerbread
  return standTopY + 1.06;
}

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
 * Creates planar top-down UVs so top stencils (like the Gustavus 3-point royal crown)
 * map seamlessly and un-distorted right across the cake crown.
 */
function applyPlanarTopUVs(geo: THREE.BufferGeometry, radius: number, rotateZ = 0) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const cos = Math.cos(rotateZ);
  const sin = Math.sin(rotateZ);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const rx = x * cos - z * sin;
    const rz = x * sin + z * cos;
    uv[i * 2] = 0.5 + rx / (radius * 2);
    uv[i * 2 + 1] = 0.5 - rz / (radius * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export function buildSwedishGustavCake(
  textures: ProceduralTextureSet,
  initialDesign: CakeDesignId = 'bear'
): CakeAssembly {
  const root = new THREE.Group();
  root.name = 'NordicBirthdayCake';

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  let currentDesign: CakeDesignId = initialDesign;
  let activeFlagCloth: { geo: THREE.PlaneGeometry; basePos: Float32Array } | null = null;
  interface AnimatedReindeer {
    pivot: THREE.Group;
    body: THREE.Group;
    legs: THREE.Mesh[];
    miniFlagGeo: THREE.PlaneGeometry;
    miniFlagBase: Float32Array;
    baseAngle: number;
    radius: number;
    baseY: number;
    phase: number;
  }
  let activeReindeer: AnimatedReindeer[] = [];
  let activeSantaWaveArm: THREE.Group | null = null;
  let activeSantaGroup: THREE.Group | null = null;
  let activeSantaBaseY = 0;
  let activeSantaHitMesh: THREE.Mesh | null = null;
  let santaDancing = false;
  interface AnimatedSnowplow {
    pivot: THREE.Group;
    body: THREE.Group;
    wheels: THREE.Group[];
    beaconMat: THREE.MeshStandardMaterial;
    beaconSpinner: THREE.Object3D;
    snowPuffs: { mesh: THREE.Mesh; phase: number; baseX: number; baseY: number; baseZ: number }[];
    orbitRadius: number;
    baseY: number;
    startAngle: number;
  }
  let activeSnowplow: AnimatedSnowplow | null = null;

  // --- Shared Gustavsberg-Inspired Porcelain Pedestal Stand (y=0 flush!) ---
  const porcelainMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xfaf5ec,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    })
  );
  const porcelainTopMat = track(
    new THREE.MeshPhysicalMaterial({
      map: textures.porcelainRim,
      roughness: 0.18,
      metalness: 0.04,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    })
  );
  const giltMat = track(new THREE.MeshStandardMaterial({ color: 0xc99c4a, metalness: 0.9, roughness: 0.24 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd1a24f, metalness: 0.88, roughness: 0.28 }));
  const wickCharMat = track(new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.96 }));

  const standProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(1.12, 0.0),
    new THREE.Vector2(1.15, 0.03),
    new THREE.Vector2(1.06, 0.085),
    new THREE.Vector2(0.84, 0.13),
    new THREE.Vector2(0.46, 0.2),
    new THREE.Vector2(0.32, 0.28),
    new THREE.Vector2(0.42, 0.34),
    new THREE.Vector2(0.3, 0.4),
    new THREE.Vector2(0.38, 0.48),
    new THREE.Vector2(1.02, 0.53),
    new THREE.Vector2(1.86, 0.56),
    new THREE.Vector2(1.94, 0.6),
    new THREE.Vector2(1.95, 0.645),
    new THREE.Vector2(1.88, 0.645),
    new THREE.Vector2(1.78, 0.61),
    new THREE.Vector2(0.001, 0.605),
  ];
  const standMesh = new THREE.Mesh(track(new THREE.LatheGeometry(standProfile, 72)), porcelainMat);
  standMesh.castShadow = true;
  standMesh.receiveShadow = true;
  root.add(standMesh);

  const plateTopGeo = track(new THREE.CircleGeometry(1.89, 72));
  plateTopGeo.rotateX(-Math.PI / 2);
  const plateTop = new THREE.Mesh(plateTopGeo, porcelainTopMat);
  plateTop.position.y = 0.616;
  plateTop.receiveShadow = true;
  root.add(plateTop);

  const rimTorus = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.925, 0.014, 12, 80)).rotateX(Math.PI / 2),
    giltMat
  );
  rimTorus.position.y = 0.635;
  root.add(rimTorus);

  const footTorus = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.135, 0.013, 12, 64)).rotateX(Math.PI / 2),
    giltMat
  );
  footTorus.position.y = 0.032;
  root.add(footTorus);

  const collarTorus = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.422, 0.014, 12, 48)).rotateX(Math.PI / 2),
    giltMat
  );
  collarTorus.position.y = 0.34;
  root.add(collarTorus);

  // Dynamic cake body container (cleared & rebuilt cleanly on design switch)
  const designGroup = new THREE.Group();
  designGroup.name = 'CakeDesignContent';
  root.add(designGroup);
  const designDisposables: { dispose: () => void }[] = [];
  const dTrack = <T extends { dispose: () => void }>(item: T): T => {
    designDisposables.push(item);
    return item;
  };

  function clearDesign() {
    while (designGroup.children.length > 0) {
      designGroup.remove(designGroup.children[0]);
    }
    for (const d of designDisposables) d.dispose();
    designDisposables.length = 0;
    activeFlagCloth = null;
    activeReindeer = [];
    activeSantaWaveArm = null;
    activeSantaGroup = null;
    activeSantaHitMesh = null;
    activeSnowplow = null;
  }

  function makeDomeGeometry(maxR: number, height: number): THREE.LatheGeometry {
    const profile: THREE.Vector2[] = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(maxR, 0.0),
    ];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const r = Math.max(0.001, maxR * Math.pow(Math.cos(f * Math.PI * 0.5), 0.72));
      const y = height * Math.pow(Math.sin(f * Math.PI * 0.5), 0.68);
      profile.push(new THREE.Vector2(r, y));
    }
    return new THREE.LatheGeometry(profile, 84);
  }

  // =========================================================================
  // DESIGN 1: GUSTAVUS CROWN CAKE + SMALL SWEDISH NATIONAL FLAG
  // =========================================================================
  function buildGustavusCake() {
    // Metallic brushed gold circular cake board (exact Janeling reference!)
    const boardMat = dTrack(
      new THREE.MeshStandardMaterial({ color: 0xd9b252, metalness: 0.86, roughness: 0.26 })
    );
    const board = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(1.76, 1.76, 0.025, 72)), boardMat);
    board.position.y = 0.625;
    board.receiveShadow = true;
    designGroup.add(board);

    // Classic Swedish rounded dome with planar top UVs showing the bare yellow 3-point royal crown in cocoa powder!
    const domeGeo = dTrack(makeDomeGeometry(1.48, 1.02));
    applyPlanarTopUVs(domeGeo, 1.54, 0);
    const domeMat = dTrack(
      new THREE.MeshPhysicalMaterial({
        map: textures.gustavusCrownTop,
        roughness: 0.9,
        roughnessMap: textures.sugarRoughness,
        bumpMap: textures.sugarBump,
        bumpScale: 0.015,
        metalness: 0.0,
        sheen: 0.55,
        sheenColor: new THREE.Color(0xf7e396),
      })
    );
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 0.635;
    dome.castShadow = true;
    dome.receiveShadow = true;
    designGroup.add(dome);

    // Subtle cocoa-mist side skirt cylinder hugging the lower rim so side profile reads yellow-to-cocoa
    const sideGeo = dTrack(new THREE.CylinderGeometry(1.472, 1.485, 0.36, 72, 1, true));
    const sideMat = dTrack(
      new THREE.MeshStandardMaterial({
        map: textures.gustavusSide,
        roughness: 0.88,
        bumpMap: textures.sugarBump,
        bumpScale: 0.01,
      })
    );
    const side = new THREE.Mesh(sideGeo, sideMat);
    side.position.y = 0.815;
    side.receiveShadow = true;
    designGroup.add(side);

    // --- Sculpted 3D Equestrian Model: King Gustavus Adolphus on his Rearing Warhorse ---
    const eqX = -0.08;
    const eqZ = -0.05;
    const eqY = surfaceHeightAt('gustavus', Math.hypot(eqX, eqZ)) - 0.03;

    const eqGroup = new THREE.Group();
    eqGroup.position.set(eqX, eqY, eqZ);
    eqGroup.rotation.y = -0.18; // proud three-quarter front angle facing across the cake
    eqGroup.scale.setScalar(1.18);

    // Materials matching the attached equestrian painting
    const horseCoatMat = dTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x62686e, roughness: 0.56, sheen: 0.35, sheenColor: new THREE.Color(0xc5cdd4) })
    );
    const horseDarkMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x35393e, roughness: 0.62 }));
    const hoofMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.38, metalness: 0.12 }));
    const maneMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xede2c9, roughness: 0.78 }));
    const leatherMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x4f3523, roughness: 0.52 }));
    const saddlePadMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.74 }));
    const buffcoatMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xd49c4e, roughness: 0.62 }));
    const sashMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x275f63, roughness: 0.66 }));
    const laceMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.72 }));
    const bootMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x1e1917, roughness: 0.34, metalness: 0.08 }));
    const skinMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf1c2a0, roughness: 0.56 }));
    const blushMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xdf947d, roughness: 0.68 }));
    const hairMat = dTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0x95632f,
        roughness: 0.66,
        sheen: 0.28,
        sheenColor: new THREE.Color(0xdba95c),
      })
    );
    const beardMat = dTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0xb5803a,
        roughness: 0.62,
        sheen: 0.32,
        sheenColor: new THREE.Color(0xf0d28c),
      })
    );
    const bladeMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xd2d8de, metalness: 0.94, roughness: 0.18 }));
    const turfMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x4b472d, roughness: 0.88 }));
    const eqEyeMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.24 }));
    const kingIrisMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x35668c, roughness: 0.22 }));

    // Ornate oval brushed-gold pedestal base + subtle mossy ground mound
    const baseRim = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.46, 0.49, 0.045, 36)),
      giltMat
    );
    baseRim.scale.set(1.06, 1, 0.5);
    baseRim.position.y = 0.022;
    baseRim.castShadow = true;
    baseRim.receiveShadow = true;
    eqGroup.add(baseRim);

    const turf = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.42, 0.44, 0.024, 32)),
      turfMat
    );
    turf.scale.set(1.04, 1, 0.47);
    turf.position.y = 0.048;
    turf.receiveShadow = true;
    eqGroup.add(turf);

    // Helper to place a tapering limb between two 3D points cleanly
    const addSegment = (
      parent: THREE.Object3D,
      a: [number, number, number],
      b: [number, number, number],
      rTop: number,
      rBot: number,
      mat: THREE.Material
    ) => {
      const va = new THREE.Vector3(...a);
      const vb = new THREE.Vector3(...b);
      const dir = new THREE.Vector3().subVectors(vb, va);
      const len = dir.length();
      const seg = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(rBot, rTop, len, 10)), mat);
      seg.position.copy(va).add(vb).multiplyScalar(0.5);
      seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      seg.castShadow = true;
      parent.add(seg);
      return seg;
    };

    // --- Dappled Grey Rearing Warhorse (facing +X!) ---
    // Rear hooves planted firmly on the oval gold/turf pedestal
    for (const s of [-1, 1]) {
      const z = s * 0.078;
      // Haunch/thigh from croup down to hock
      addSegment(eqGroup, [-0.19, 0.3, z], [-0.26, 0.165, z * 1.05], 0.056, 0.036, horseCoatMat);
      // Lower hind cannon down to fetlock
      addSegment(eqGroup, [-0.26, 0.165, z * 1.05], [-0.19, 0.078, z], 0.03, 0.022, horseDarkMat);
      // Cream fetlock feather tuft
      const feather = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.03, 8, 6)), maneMat);
      feather.scale.set(1.15, 0.9, 0.72);
      feather.position.set(-0.205, 0.088, z);
      eqGroup.add(feather);
      // Hoof anchored solidly onto pedestal turf
      const hoof = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.024, 0.03, 0.032, 10)), hoofMat);
      hoof.position.set(-0.18, 0.064, z);
      hoof.castShadow = true;
      eqGroup.add(hoof);
    }

    // Lush sweeping cream tail cascading gracefully from the croup to the rear pedestal
    const tailPoints: [number, number, number, number, number, number][] = [
      [-0.3, 0.31, 0, 0.062, 0.09, 0.06],
      [-0.36, 0.22, 0.01, 0.072, 0.12, 0.072],
      [-0.39, 0.12, 0.015, 0.068, 0.11, 0.066],
      [-0.36, 0.07, 0.01, 0.054, 0.048, 0.056],
    ];
    for (const [tx, ty, tz, sx, sy, sz] of tailPoints) {
      const tuft = new THREE.Mesh(dTrack(new THREE.SphereGeometry(1, 12, 10)), maneMat);
      tuft.position.set(tx, ty, tz);
      tuft.scale.set(sx, sy, sz);
      tuft.castShadow = true;
      eqGroup.add(tuft);
    }

    // Rearing horse body pivot (pitched heroically upward ~30°)
    const horsePivot = new THREE.Group();
    horsePivot.position.set(-0.14, 0.31, 0);
    horsePivot.rotation.z = 0.54;

    // Muscular barrel torso, croup & deep broad chest
    const barrel = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.125, 18, 14)), horseCoatMat);
    barrel.scale.set(1.88, 0.96, 0.88);
    barrel.position.set(0.14, 0.02, 0);
    barrel.castShadow = true;
    horsePivot.add(barrel);

    const croup = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.118, 14, 12)), horseCoatMat);
    croup.scale.set(1.18, 0.96, 0.92);
    croup.position.set(-0.08, 0.01, 0);
    croup.castShadow = true;
    horsePivot.add(croup);

    const chest = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.128, 14, 12)), horseCoatMat);
    chest.scale.set(1.06, 1.04, 0.94);
    chest.position.set(0.28, 0.05, 0);
    chest.castShadow = true;
    horsePivot.add(chest);

    // Saddle pad (warm brown velvet with gold border trim)
    const pad = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.24, 0.022, 0.24)), saddlePadMat);
    pad.position.set(0.08, 0.132, 0);
    pad.castShadow = true;
    horsePivot.add(pad);
    const padTrim = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.254, 0.01, 0.254)), giltMat);
    padTrim.position.set(0.08, 0.125, 0);
    horsePivot.add(padTrim);

    // --- Sculpted High-Arched Baroque Neck & Head (beveled ExtrudeGeometry silhouettes!) ---
    const neckGroup = new THREE.Group();
    neckGroup.position.set(0.32, 0.05, 0);
    neckGroup.rotation.z = -0.54; // matches rearing horsePivot (+0.54) so neck rises cleanly near-vertical!

    // Smooth S-curved muscular equine neck profile
    const neckShape = new THREE.Shape();
    neckShape.moveTo(-0.085, -0.02);
    neckShape.bezierCurveTo(-0.095, 0.09, -0.055, 0.21, -0.005, 0.275);
    neckShape.lineTo(0.068, 0.255);
    neckShape.bezierCurveTo(0.095, 0.165, 0.092, 0.05, 0.09, -0.02);
    neckShape.closePath();

    const neckDepth = 0.072;
    const neckGeo = dTrack(
      new THREE.ExtrudeGeometry(neckShape, {
        depth: neckDepth,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.018,
        bevelSegments: 6,
        curveSegments: 18,
      })
    );
    neckGeo.translate(0, 0, -neckDepth * 0.5);
    const neckMesh = new THREE.Mesh(neckGeo, horseCoatMat);
    neckMesh.castShadow = true;
    neckMesh.receiveShadow = true;
    neckGroup.add(neckMesh);

    // Sculpted flowing cream mane hugging strictly the back crest of the neck (never blocks Gustavus!)
    const maneShape = new THREE.Shape();
    maneShape.moveTo(-0.072, 0.01);
    maneShape.bezierCurveTo(-0.128, 0.06, -0.132, 0.16, -0.068, 0.245);
    maneShape.quadraticCurveTo(-0.035, 0.282, 0.002, 0.276);
    maneShape.bezierCurveTo(-0.038, 0.205, -0.078, 0.105, -0.07, 0.01);
    maneShape.closePath();

    const maneDepth = 0.04;
    const maneGeo = dTrack(
      new THREE.ExtrudeGeometry(maneShape, {
        depth: maneDepth,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.01,
        bevelSegments: 4,
        curveSegments: 16,
      })
    );
    maneGeo.translate(0, 0, -maneDepth * 0.5);
    const maneMesh = new THREE.Mesh(maneGeo, maneMat);
    maneMesh.castShadow = true;
    neckGroup.add(maneMesh);

    // Sculpted Baroque Horse Head Profile (local +X = forward to nose tip, +Y = up to ears, ±Z = cheeks)
    const headGroup = new THREE.Group();
    headGroup.position.set(0.038, 0.268, 0);
    headGroup.rotation.z = -0.34; // noble proud Baroque tuck!

    const headShape = new THREE.Shape();
    headShape.moveTo(-0.048, -0.032); // throatlatch back
    headShape.quadraticCurveTo(-0.066, 0.018, -0.028, 0.056); // rounded poll behind ears
    headShape.quadraticCurveTo(0.008, 0.068, 0.045, 0.048); // forehead / brow arch
    headShape.bezierCurveTo(0.092, 0.024, 0.145, 0.004, 0.186, -0.006); // sleek horse nasal bridge
    headShape.quadraticCurveTo(0.204, -0.012, 0.198, -0.038); // soft flared muzzle tip
    headShape.quadraticCurveTo(0.186, -0.056, 0.158, -0.054); // upper/lower lip chin
    headShape.bezierCurveTo(0.112, -0.05, 0.068, -0.046, 0.028, -0.066); // jaw underside curving into jowl
    headShape.quadraticCurveTo(-0.028, -0.072, -0.048, -0.032); // full rounded cheek jowl!
    headShape.closePath();

    const headDepth = 0.044;
    const headGeo = dTrack(
      new THREE.ExtrudeGeometry(headShape, {
        depth: headDepth,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.012,
        bevelSegments: 6,
        curveSegments: 20,
      })
    );
    headGeo.translate(0, 0, -headDepth * 0.5);
    const headMesh = new THREE.Mesh(headGeo, horseCoatMat);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    headGroup.add(headMesh);

    // Subtle soft dark muzzle shading around nose & lips
    const muzzleShade = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.03, 12, 10)), horseDarkMat);
    muzzleShade.scale.set(1.22, 0.86, 0.96);
    muzzleShade.position.set(0.172, -0.032, 0);
    headGroup.add(muzzleShade);

    // White diamond forehead blaze stripe following the front nasal bridge
    const blaze = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.115, 0.012, 0.014)), maneMat);
    blaze.position.set(0.105, 0.022, 0);
    blaze.rotation.z = -0.34;
    headGroup.add(blaze);

    // Cream forelock tuft sweeping softly between the ears
    const forelock = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.02, 8, 6)), maneMat);
    forelock.scale.set(1.3, 0.68, 0.85);
    forelock.position.set(0.025, 0.06, 0);
    forelock.rotation.z = -0.45;
    headGroup.add(forelock);

    // Leather bridle: noseband, browband & cheek straps
    const noseband = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.035, 0.005, 6, 18)), leatherMat);
    noseband.rotation.y = Math.PI / 2;
    noseband.rotation.z = -0.18;
    noseband.position.set(0.132, -0.024, 0);
    headGroup.add(noseband);

    const browband = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.044, 0.0045, 6, 14, Math.PI)), leatherMat);
    browband.rotation.y = Math.PI / 2;
    browband.position.set(0.02, 0.036, 0);
    headGroup.add(browband);

    const glintMat = dTrack(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    for (const s of [-1, 1]) {
      // Alert sculpted pointed ears rising cleanly from the top of the poll
      const earShape = new THREE.Shape();
      earShape.moveTo(-0.016, 0);
      earShape.quadraticCurveTo(-0.012, 0.046, 0.004, 0.068);
      earShape.quadraticCurveTo(0.018, 0.044, 0.016, 0);
      earShape.closePath();
      const earGeo = dTrack(
        new THREE.ExtrudeGeometry(earShape, {
          depth: 0.008,
          bevelEnabled: true,
          bevelThickness: 0.005,
          bevelSize: 0.003,
          bevelSegments: 2,
        })
      );
      earGeo.translate(0, 0, -0.004);
      const ear = new THREE.Mesh(earGeo, horseCoatMat);
      ear.position.set(-0.012, 0.056, s * 0.028);
      ear.rotation.z = -0.22;
      ear.rotation.x = s * 0.16;
      ear.castShadow = true;
      headGroup.add(ear);

      // Expressive glossy dark horse eyes seated neatly on the brow + tiny catchlight dot
      const hEye = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0105, 10, 8)), eqEyeMat);
      hEye.position.set(0.038, 0.022, s * 0.044);
      headGroup.add(hEye);
      const hGlint = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.003, 6, 6)), glintMat);
      hGlint.position.set(0.042, 0.025, s * 0.051);
      headGroup.add(hGlint);

      // Flared dark nostrils at muzzle tip
      const nostril = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0085, 8, 6)), hoofMat);
      nostril.scale.set(1.2, 0.75, 0.75);
      nostril.position.set(0.188, -0.018, s * 0.022);
      headGroup.add(nostril);

      // Leather cheek strap linking browband cleanly down to bit ring
      addSegment(
        headGroup,
        [0.02, 0.032, s * 0.042],
        [0.15, -0.038, s * 0.038],
        0.0042,
        0.0042,
        leatherMat
      );

      // Brass bit ring at corner of mouth
      const bitRing = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.012, 0.003, 6, 12)), giltMat);
      bitRing.position.set(0.152, -0.04, s * 0.04);
      headGroup.add(bitRing);
    }

    neckGroup.add(headGroup);
    horsePivot.add(neckGroup);

    // Both front legs lifted dramatically high & bent at the knees (levade pose!)
    const frontLegConfigs: { z: number; knee: [number, number, number]; hoof: [number, number, number] }[] = [
      { z: 0.082, knee: [0.49, 0.01, 0.092], hoof: [0.42, -0.13, 0.088] },
      { z: -0.082, knee: [0.51, -0.04, -0.09], hoof: [0.45, -0.19, -0.086] },
    ];
    for (const fl of frontLegConfigs) {
      addSegment(horsePivot, [0.3, 0.02, fl.z], fl.knee, 0.042, 0.028, horseCoatMat);
      addSegment(horsePivot, fl.knee, fl.hoof, 0.026, 0.02, horseDarkMat);
      const fFeather = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.024, 8, 6)), maneMat);
      fFeather.position.set(fl.hoof[0] - 0.01, fl.hoof[1] + 0.02, fl.hoof[2]);
      horsePivot.add(fFeather);
      const fHoof = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.02, 0.025, 0.026, 8)), hoofMat);
      fHoof.position.set(fl.hoof[0], fl.hoof[1] - 0.01, fl.hoof[2]);
      fHoof.rotation.z = -0.75;
      horsePivot.add(fHoof);
    }

    eqGroup.add(horsePivot);

    // --- King Gustavus Adolphus Seated Proudly Upright in the Saddle ---
    const rider = new THREE.Group();
    rider.position.set(-0.11, 0.46, 0.0);

    // Flared golden-buff leather coat skirt (tassets) resting over the saddle
    const coatSkirt = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.082, 0.125, 0.15, 14)),
      buffcoatMat
    );
    coatSkirt.position.set(0.0, 0.06, 0.0);
    coatSkirt.castShadow = true;
    rider.add(coatSkirt);

    // Broad royal torso in ochre buffcoat
    const rTorso = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.084, 0.078, 0.18, 14)), buffcoatMat);
    rTorso.scale.set(0.95, 1, 1.1);
    rTorso.position.set(0.0, 0.2, 0.0);
    rTorso.castShadow = true;
    rider.add(rTorso);

    // Iconic wide teal-blue royal sash draped diagonally across chest & waist + golden crown studs
    const sashChest = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.095, 0.026, 8, 18)), sashMat);
    sashChest.position.set(0.0, 0.215, 0.0);
    sashChest.rotation.set(0.32, 0.18, -0.68);
    rider.add(sashChest);

    for (const [cx, cy, cz] of [
      [0.055, 0.255, 0.072],
      [0.015, 0.222, 0.094],
      [-0.028, 0.188, 0.088],
    ] as [number, number, number][]) {
      const crownPin = new THREE.Mesh(dTrack(new THREE.OctahedronGeometry(0.0085, 0)), giltMat);
      crownPin.position.set(cx, cy, cz);
      crownPin.scale.set(1.15, 0.85, 0.65);
      rider.add(crownPin);
    }

    const sashWaist = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.088, 0.02, 8, 18)), sashMat);
    sashWaist.rotation.x = Math.PI / 2;
    sashWaist.position.set(0.0, 0.145, 0.0);
    rider.add(sashWaist);

    // Wide falling white Baroque lace collar draping proudly over buffcoat shoulders & chest
    const collarBand = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.036, 0.044, 0.022, 16)), laceMat);
    collarBand.position.set(0.0, 0.298, 0.002);
    rider.add(collarBand);

    const collarCape = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.042, 0.122, 0.042, 20, 1, false)),
      laceMat
    );
    collarCape.scale.set(0.92, 1.0, 1.06);
    collarCape.position.set(0.004, 0.278, 0.014);
    collarCape.rotation.x = 0.22;
    collarCape.castShadow = true;
    rider.add(collarCape);

    for (const s of [-1, 1]) {
      const lapel = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.056, 0.009, 0.095)), laceMat);
      lapel.position.set(0.036 * s, 0.268, 0.068);
      lapel.rotation.set(0.46, s * -0.24, s * -0.22);
      lapel.castShadow = true;
      rider.add(lapel);
    }

    // Short neck connecting collar cleanly to head
    const rNeck = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.027, 0.034, 0.056, 12)), skinMat);
    rNeck.position.set(0.0, 0.322, 0.004);
    rider.add(rNeck);

    // Dignified royal head turned toward the 3/4 portrait gaze in the oil painting
    const rHead = new THREE.Group();
    rHead.position.set(0.0, 0.386, 0.008);
    rHead.rotation.set(-0.04, 0.28, 0.0);

    // 1. Cranium + proportionate forehead + smooth cheekbones & tapered jawline
    const cranium = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.06, 22, 18)), skinMat);
    cranium.scale.set(0.87, 1.04, 0.99);
    cranium.position.set(0, 0.009, -0.004);
    cranium.castShadow = true;
    rHead.add(cranium);

    const jaw = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.047, 0.029, 0.064, 16)), skinMat);
    jaw.scale.set(0.85, 1.0, 0.96);
    jaw.position.set(0, -0.025, 0.01);
    jaw.rotation.x = -0.13;
    jaw.castShadow = true;
    rHead.add(jaw);

    const chin = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.023, 12, 10)), skinMat);
    chin.scale.set(0.88, 0.92, 1.04);
    chin.position.set(0, -0.045, 0.034);
    rHead.add(chin);

    // Subtle noble brow arch & warm rosy cheekbones matching the royal portrait
    const browRidge = new THREE.Mesh(
      dTrack(new THREE.TorusGeometry(0.038, 0.0068, 8, 14, Math.PI * 0.72)),
      skinMat
    );
    browRidge.rotation.set(Math.PI * 0.42, 0, Math.PI * 0.14);
    browRidge.position.set(0, 0.023, 0.029);
    rHead.add(browRidge);

    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.02, 12, 10)), blushMat);
      cheek.scale.set(0.95, 0.76, 0.82);
      cheek.position.set(0.027 * s, -0.007, 0.037);
      rHead.add(cheek);
    }

    // 2. Full, thick swept-back golden-chestnut royal hair coif (zero bald crown from any angle!)
    const hairFullCap = new THREE.Mesh(
      dTrack(new THREE.SphereGeometry(0.0635, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      hairMat
    );
    hairFullCap.scale.set(0.91, 1.06, 1.04);
    hairFullCap.position.set(0, 0.015, -0.007);
    hairFullCap.rotation.x = -0.22; // covers entire top scalp up to natural forehead hairline!
    hairFullCap.castShadow = true;
    rHead.add(hairFullCap);

    // Back occipital dome so back/side hair meets collar naturally
    const hairOcciput = new THREE.Mesh(
      dTrack(new THREE.SphereGeometry(0.062, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58)),
      hairMat
    );
    hairOcciput.scale.set(0.92, 1.02, 1.04);
    hairOcciput.position.set(0, 0.006, -0.015);
    hairOcciput.rotation.x = -1.18;
    hairOcciput.castShadow = true;
    rHead.add(hairOcciput);

    // Softly brushed-back wavy crown ridges rising gently from the forehead hairline
    for (let strand = -3; strand <= 3; strand++) {
      const sx = strand * 0.0135;
      const arch = 1 - Math.abs(strand) * 0.14;
      const strandCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.82, 0.044 + arch * 0.007, 0.044 - Math.abs(strand) * 0.006),
        new THREE.Vector3(sx * 0.96, 0.066 + arch * 0.012, 0.018 - Math.abs(strand) * 0.005),
        new THREE.Vector3(sx * 1.06, 0.068 + arch * 0.008, -0.025),
        new THREE.Vector3(sx * 1.02, 0.026, -0.066 + Math.abs(strand) * 0.004),
        new THREE.Vector3(sx * 0.9, -0.036, -0.056 + Math.abs(strand) * 0.005),
      ]);
      const strandGeo = dTrack(new THREE.TubeGeometry(strandCurve, 14, 0.0105, 8, false));
      const strandMesh = new THREE.Mesh(strandGeo, hairMat);
      strandMesh.castShadow = true;
      rHead.add(strandMesh);
    }

    // Lush wavy side-swept hair framing both temples & sweeping around behind the ears to nape
    for (const s of [-1, 1]) {
      const upperSideWave = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.035 * s, 0.048, 0.034),
        new THREE.Vector3(0.051 * s, 0.041, 0.004),
        new THREE.Vector3(0.057 * s, 0.022, -0.028),
        new THREE.Vector3(0.047 * s, -0.028, -0.048),
      ]);
      const upperSideMesh = new THREE.Mesh(
        dTrack(new THREE.TubeGeometry(upperSideWave, 12, 0.0125, 8, false)),
        hairMat
      );
      upperSideMesh.castShadow = true;
      rHead.add(upperSideMesh);

      const lowerSideWave = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.046 * s, 0.028, 0.018),
        new THREE.Vector3(0.058 * s, 0.014, -0.015),
        new THREE.Vector3(0.053 * s, -0.022, -0.038),
      ]);
      const lowerSideMesh = new THREE.Mesh(
        dTrack(new THREE.TubeGeometry(lowerSideWave, 10, 0.0115, 7, false)),
        hairMat
      );
      lowerSideMesh.castShadow = true;
      rHead.add(lowerSideMesh);
    }

    // 3. Dignified straight-noble royal nose
    const noseShape = new THREE.Shape();
    noseShape.moveTo(-0.005, 0.021);
    noseShape.lineTo(0.0075, 0.021);
    noseShape.quadraticCurveTo(0.018, 0.004, 0.021, -0.011);
    noseShape.quadraticCurveTo(0.02, -0.0165, 0.011, -0.0165);
    noseShape.lineTo(-0.005, -0.014);
    noseShape.closePath();

    const noseGeo = dTrack(
      new THREE.ExtrudeGeometry(noseShape, {
        depth: 0.007,
        bevelEnabled: true,
        bevelThickness: 0.0045,
        bevelSize: 0.0035,
        bevelSegments: 3,
      })
    );
    noseGeo.translate(0, 0, -0.0035);
    noseGeo.rotateY(-Math.PI / 2); // Profile points along +Z
    const rNose = new THREE.Mesh(noseGeo, skinMat);
    rNose.position.set(0, -0.001, 0.051);
    rNose.castShadow = true;
    rHead.add(rNose);

    for (const s of [-1, 1]) {
      const nostrilWing = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0058, 8, 6)), skinMat);
      nostrilWing.scale.set(0.85, 0.72, 0.95);
      nostrilWing.position.set(0.0068 * s, -0.0135, 0.059);
      rHead.add(nostrilWing);
    }

    // 4. Calm royal blue eyes, natural eyebrows & sculpted ears behind wavy side hair
    const rScleraMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf6efe6, roughness: 0.35 }));
    const rLipMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xd08972, roughness: 0.52 }));
    const rGlintMat = dTrack(new THREE.MeshBasicMaterial({ color: 0xffffff }));

    for (const s of [-1, 1]) {
      const rEar = new THREE.Group();
      rEar.position.set(0.053 * s, 0.001, -0.009);
      rEar.rotation.y = s * -0.18;
      const earShell = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0135, 10, 8)), skinMat);
      earShell.scale.set(0.45, 1.22, 0.84);
      rEar.add(earShell);
      const earRim = new THREE.Mesh(
        dTrack(new THREE.TorusGeometry(0.0125, 0.0036, 6, 14, Math.PI * 1.45)),
        skinMat
      );
      earRim.rotation.set(0, Math.PI / 2, s * 0.25);
      earRim.position.x = s * 0.002;
      rEar.add(earRim);
      rHead.add(rEar);

      // Dignified arched eyebrow
      const browCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0075 * s, 0.0235, 0.054),
        new THREE.Vector3(0.02 * s, 0.0268, 0.051),
        new THREE.Vector3(0.033 * s, 0.0225, 0.044),
      ]);
      const brow = new THREE.Mesh(
        dTrack(new THREE.TubeGeometry(browCurve, 8, 0.0029, 6, false)),
        hairMat
      );
      rHead.add(brow);

      // Royal blue eye with natural eyelid & gentle pupil
      const eyeSocket = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0086, 12, 8)), rScleraMat);
      eyeSocket.scale.set(1.16, 0.72, 0.74);
      eyeSocket.position.set(0.0195 * s, 0.0132, 0.0495);
      rHead.add(eyeSocket);

      const blueIris = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0056, 10, 8)), kingIrisMat);
      blueIris.scale.set(1.0, 1.0, 0.75);
      blueIris.position.set(0.0195 * s, 0.0128, 0.0532);
      rHead.add(blueIris);

      const pupil = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0031, 8, 6)), eqEyeMat);
      pupil.position.set(0.0195 * s, 0.0128, 0.0558);
      rHead.add(pupil);

      const rGlint = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0014, 6, 6)), rGlintMat);
      rGlint.position.set(0.021 * s, 0.0145, 0.0582);
      rHead.add(rGlint);

      const upperLid = new THREE.Mesh(
        dTrack(new THREE.TorusGeometry(0.0084, 0.0025, 6, 10, Math.PI)),
        skinMat
      );
      upperLid.position.set(0.0195 * s, 0.0145, 0.0512);
      upperLid.rotation.z = s * -0.08;
      rHead.add(upperLid);
    }

    // 5. Lush golden-blond handlebar mustache, subtle serene lips & full stately Van Dyke goatee
    for (const s of [-1, 1]) {
      const mMainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.001 * s, -0.0195, 0.059),
        new THREE.Vector3(0.016 * s, -0.0215, 0.057),
        new THREE.Vector3(0.031 * s, -0.019, 0.048),
        new THREE.Vector3(0.041 * s, -0.011, 0.039),
      ]);
      const mMain = new THREE.Mesh(
        dTrack(new THREE.TubeGeometry(mMainCurve, 12, 0.0064, 8, false)),
        beardMat
      );
      mMain.castShadow = true;
      rHead.add(mMain);

      // Tapered outer curl tip
      const mTipCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.032 * s, -0.0185, 0.047),
        new THREE.Vector3(0.044 * s, -0.012, 0.038),
        new THREE.Vector3(0.049 * s, -0.004, 0.034),
      ]);
      const mTip = new THREE.Mesh(
        dTrack(new THREE.TubeGeometry(mTipCurve, 8, 0.0036, 6, false)),
        beardMat
      );
      rHead.add(mTip);
    }

    const mouthLip = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.0105, 10, 8)), rLipMat);
    mouthLip.scale.set(1.22, 0.42, 0.65);
    mouthLip.position.set(0, -0.0295, 0.052);
    rHead.add(mouthLip);

    // Full golden-blond royal Van Dyke goatee wedge framing the chin down to the falling lace collar
    const goateeProfile = new THREE.Shape();
    goateeProfile.moveTo(-0.012, 0.0);
    goateeProfile.quadraticCurveTo(0.015, -0.004, 0.019, -0.024);
    goateeProfile.quadraticCurveTo(0.017, -0.05, 0.006, -0.068);
    goateeProfile.quadraticCurveTo(-0.008, -0.048, -0.014, -0.016);
    goateeProfile.closePath();

    const goateeGeo = dTrack(
      new THREE.ExtrudeGeometry(goateeProfile, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.007,
        bevelSize: 0.006,
        bevelSegments: 3,
      })
    );
    goateeGeo.translate(0, 0, -0.012);
    goateeGeo.rotateY(-Math.PI / 2);
    const goatee = new THREE.Mesh(goateeGeo, beardMat);
    goatee.position.set(0, -0.031, 0.042);
    goatee.castShadow = true;
    rHead.add(goatee);

    // Center silky soul-patch & tapered goatee tip for crisp frontal silhouette
    const goateeFrontPlume = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.032, 0.051),
      new THREE.Vector3(0, -0.058, 0.054),
      new THREE.Vector3(0, -0.088, 0.048),
    ]);
    const goateePlumeMesh = new THREE.Mesh(
      dTrack(new THREE.TubeGeometry(goateeFrontPlume, 10, 0.0095, 8, false)),
      beardMat
    );
    goateePlumeMesh.castShadow = true;
    rHead.add(goateePlumeMesh);

    const goateeTipCone = new THREE.Mesh(dTrack(new THREE.ConeGeometry(0.011, 0.032, 10)), beardMat);
    goateeTipCone.rotation.x = Math.PI - 0.16;
    goateeTipCone.position.set(0, -0.086, 0.047);
    goateeTipCone.castShadow = true;
    rHead.add(goateeTipCone);

    rider.add(rHead);

    // Tall dark espresso riding boots straddling the horse with gleaming gold spurs & stirrups
    for (const s of [-1, 1]) {
      const bz = s * 0.12;
      addSegment(rider, [0.02, 0.04, bz * 0.85], [0.08, -0.06, bz], 0.036, 0.03, bootMat);
      addSegment(rider, [0.08, -0.06, bz], [0.05, -0.19, bz], 0.03, 0.024, bootMat);
      const rBootFoot = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.028, 8, 6)), bootMat);
      rBootFoot.scale.set(1.45, 0.65, 0.85);
      rBootFoot.position.set(0.072, -0.205, bz);
      rider.add(rBootFoot);

      const spur = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.011, 0.003, 6, 8)), giltMat);
      spur.position.set(0.032, -0.205, bz);
      rider.add(spur);
    }

    // Right arm bent back on the near side holding the drawn steel rapier straight forward!
    addSegment(rider, [-0.02, 0.25, 0.092], [-0.09, 0.14, 0.135], 0.034, 0.028, buffcoatMat);
    addSegment(rider, [-0.09, 0.14, 0.135], [-0.06, 0.095, 0.15], 0.028, 0.024, leatherMat);

    // Drawn swept-hilt rapier sword angled straight forward across his hip (just like the painting!)
    const swordGroup = new THREE.Group();
    swordGroup.position.set(-0.05, 0.098, 0.155);
    swordGroup.rotation.z = -0.04;
    const hiltGuard = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.028, 0.006, 8, 14)), giltMat);
    hiltGuard.rotation.y = Math.PI / 2;
    swordGroup.add(hiltGuard);
    const pommel = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.012, 8, 6)), giltMat);
    pommel.position.x = -0.04;
    swordGroup.add(pommel);
    const blade = new THREE.Mesh(dTrack(new THREE.ConeGeometry(0.0085, 0.44, 6)), bladeMat);
    blade.rotation.z = -Math.PI / 2;
    blade.position.x = 0.23;
    blade.scale.set(0.55, 1, 1);
    blade.castShadow = true;
    swordGroup.add(blade);
    rider.add(swordGroup);

    // Left arm angled forward holding the curved dark leather reins
    addSegment(rider, [0.02, 0.25, -0.092], [0.14, 0.18, -0.088], 0.032, 0.025, buffcoatMat);
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14, 0.18, -0.088),
      new THREE.Vector3(0.24, 0.18, -0.055),
      new THREE.Vector3(0.32, 0.22, -0.03),
    ]);
    const reinMesh = new THREE.Mesh(
      dTrack(new THREE.TubeGeometry(reinCurve, 12, 0.0055, 6, false)),
      leatherMat
    );
    rider.add(reinMesh);

    eqGroup.add(rider);
    designGroup.add(eqGroup);

    // --- Small Swedish National Flag planted neatly on back-right crown shoulder ---
    addSwedishFlag(0.6, surfaceHeightAt('gustavus', Math.hypot(0.6, -0.34)) - 0.04, -0.34, -0.22);
  }

  // Reusable gently waving Swedish national flag (official 16:10 proportions)
  function addSwedishFlag(fx: number, fy: number, fz: number, rotY = -0.22, poleHeight = 1.18) {
    const flagGroup = new THREE.Group();
    flagGroup.position.set(fx, fy, fz);
    flagGroup.rotation.set(0.06, rotY, -0.09);

    const poleMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xe6cda0, roughness: 0.72 }));
    const pole = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.012, 0.008, poleHeight, 10)),
      poleMat
    );
    pole.position.y = poleHeight * 0.46;
    pole.castShadow = true;
    flagGroup.add(pole);

    const finial = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.025, 12, 10)), giltMat);
    finial.position.y = poleHeight * 0.96;
    flagGroup.add(finial);

    const flagW = 0.56;
    const flagH = 0.35;
    const clothGeo = dTrack(new THREE.PlaneGeometry(flagW, flagH, 16, 8));
    clothGeo.translate(flagW * 0.5, 0, 0);
    const basePos = new Float32Array(clothGeo.attributes.position.array);
    const clothMat = dTrack(
      new THREE.MeshStandardMaterial({
        map: textures.swedishFlag,
        roughness: 0.76,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(0.008, poleHeight * 0.8, 0);
    cloth.castShadow = true;
    flagGroup.add(cloth);

    activeFlagCloth = { geo: clothGeo, basePos };
    designGroup.add(flagGroup);
  }

  // =========================================================================
  // DESIGN 2: MIDNIGHT BLUE DAISY CAKE (Reference 2)
  // =========================================================================
  function buildDaisyCake() {
    // Champagne-silver metallic cake board
    const boardMat = dTrack(
      new THREE.MeshStandardMaterial({ color: 0xd0c9b8, metalness: 0.85, roughness: 0.25 })
    );
    const board = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(1.78, 1.78, 0.025, 72)), boardMat);
    board.position.y = 0.625;
    board.receiveShadow = true;
    designGroup.add(board);

    // Dusty slate-blue frosted marzipan dome with powdered sugar shimmer
    const domeGeo = dTrack(makeDomeGeometry(1.48, 1.02));
    applyPlanarTopUVs(domeGeo, 1.56, 0);
    const blueMat = dTrack(
      new THREE.MeshPhysicalMaterial({
        map: textures.daisyBlueSugar,
        roughness: 0.86,
        roughnessMap: textures.sugarRoughness,
        bumpMap: textures.sugarBump,
        bumpScale: 0.016,
        sheen: 0.78,
        sheenColor: new THREE.Color(0xe5f0ff),
      })
    );
    const dome = new THREE.Mesh(domeGeo, blueMat);
    dome.position.y = 0.635;
    dome.castShadow = true;
    dome.receiveShadow = true;
    designGroup.add(dome);

    // Sculpted white marzipan daisy helper (16 radiating petals + warm yellow pollen center)
    const petalMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf8f3e8, roughness: 0.65 }));
    const centerMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf4c42e, roughness: 0.52 }));
    const pinkMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf05f6e, roughness: 0.56 }));
    const petalGeo = dTrack(new THREE.SphereGeometry(0.052, 8, 6));
    petalGeo.scale(0.55, 0.28, 2.3);
    const daisyCenterGeo = dTrack(new THREE.SphereGeometry(0.072, 12, 10));
    daisyCenterGeo.scale(1.0, 0.52, 1.0);

    const buildDaisy = (x: number, z: number, scale = 1.0) => {
      const r = Math.hypot(x, z);
      const y = surfaceHeightAt('daisy', r);
      const g = new THREE.Group();
      g.position.set(x, y + 0.018, z);
      // Tilt gracefully flush with dome slope
      const nx = x * 0.45;
      const nz = z * 0.45;
      g.lookAt(x + nx, y + 1.15, z + nz);
      g.rotateX(Math.PI / 2);

      const petals = 14;
      for (let p = 0; p < petals; p++) {
        const a = (p / petals) * Math.PI * 2;
        const pm = new THREE.Mesh(petalGeo, petalMat);
        pm.position.set(Math.cos(a) * 0.135 * scale, 0, Math.sin(a) * 0.135 * scale);
        pm.rotation.y = -a + Math.PI / 2;
        pm.scale.setScalar(scale);
        pm.castShadow = true;
        g.add(pm);
      }
      const ctr = new THREE.Mesh(daisyCenterGeo, centerMat);
      ctr.position.y = 0.022 * scale;
      ctr.scale.setScalar(scale);
      g.add(ctr);
      designGroup.add(g);
    };

    const buildPinkBud = (x: number, z: number) => {
      const r = Math.hypot(x, z);
      const y = surfaceHeightAt('daisy', r);
      const g = new THREE.Group();
      g.position.set(x, y + 0.02, z);
      const nx = x * 0.45;
      const nz = z * 0.45;
      g.lookAt(x + nx, y + 1.15, z + nz);
      g.rotateX(Math.PI / 2);

      const budGeo = dTrack(new THREE.SphereGeometry(0.056, 10, 8));
      budGeo.scale(1.0, 0.72, 1.0);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        const m = new THREE.Mesh(budGeo, pinkMat);
        m.position.set(Math.cos(a) * 0.058, 0, Math.sin(a) * 0.058);
        m.castShadow = true;
        g.add(m);
      }
      const dot = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.032, 8, 8)), centerMat);
      dot.position.y = 0.032;
      g.add(dot);
      designGroup.add(g);
    };

    // Exact ring pattern from reference photo: 5 outer daisies + 5 alternating coral-pink buds
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + Math.PI * 0.1;
      buildDaisy(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 1.0);
      const ba = a + Math.PI / 5;
      buildPinkBud(Math.cos(ba) * 0.88, Math.sin(ba) * 0.88);
    }

    // Tight fluted white buttercream star-piped collar around base
    const creamMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xfbf7ee, roughness: 0.72 }));
    const rosetteGeo = dTrack(new THREE.SphereGeometry(0.095, 10, 8));
    rosetteGeo.scale(1.05, 0.78, 1.0);
    const count = 42;
    const rosettes = new THREE.InstancedMesh(rosetteGeo, creamMat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 1.52, 0.69, Math.sin(a) * 1.52);
      dummy.rotation.set(0, -a, 0.15);
      dummy.scale.setScalar(0.95 + (i % 2) * 0.08);
      dummy.updateMatrix();
      rosettes.setMatrixAt(i, dummy.matrix);
    }
    rosettes.instanceMatrix.needsUpdate = true;
    rosettes.computeBoundingSphere();
    rosettes.castShadow = true;
    designGroup.add(rosettes);
  }

  // =========================================================================
  // DESIGN 3: DOUBLE-DECK FESTIVE BEAR & TREE CAKE
  // =========================================================================
  function buildBearTreeCake() {
    // Glossy emerald-green cake board
    const boardMat = dTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x0f6a3f, roughness: 0.25, clearcoat: 0.7 })
    );
    const board = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(1.9, 1.9, 0.04, 72)), boardMat);
    board.position.y = 0.63;
    board.receiveShadow = true;
    designGroup.add(board);

    const wallMat = dTrack(
      new THREE.MeshStandardMaterial({ map: textures.bearStripesWall, roughness: 0.58 })
    );
    const whiteMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xfaf6f0, roughness: 0.56 }));
    const redMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xcc2622, roughness: 0.44 }));
    const greenMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x16643a, roughness: 0.54 }));
    const bearBrownMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x9b6440, roughness: 0.72 }));
    const bearSnoutMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xe6cbb0, roughness: 0.75 }));
    const eyeMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x1e1510, roughness: 0.3 }));

    // --- LOWER DECK (bold red & white vertical stripes) ---
    const lowerCyl = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(1.48, 1.48, 0.72, 72)), [
      wallMat,
      whiteMat,
      whiteMat,
    ]);
    lowerCyl.position.y = 1.01;
    lowerCyl.castShadow = true;
    lowerCyl.receiveShadow = true;
    designGroup.add(lowerCyl);

    // Emerald-green piped pine garland around base of lower deck
    const baseGarlandGeo = dTrack(new THREE.SphereGeometry(0.088, 10, 8));
    baseGarlandGeo.scale(1.12, 0.78, 0.92);
    const bgCount = 46;
    const baseGarland = new THREE.InstancedMesh(baseGarlandGeo, greenMat, bgCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < bgCount; i++) {
      const a = (i / bgCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 1.5, 0.72 + Math.sin(i * 1.5) * 0.015, Math.sin(a) * 1.5);
      dummy.rotation.set(0, -a, 0.28);
      dummy.scale.setScalar(0.96 + (i % 2) * 0.1);
      dummy.updateMatrix();
      baseGarland.setMatrixAt(i, dummy.matrix);
    }
    baseGarland.instanceMatrix.needsUpdate = true;
    baseGarland.computeBoundingSphere();
    designGroup.add(baseGarland);

    // Big crimson fondant ribbon bow centered on the front lower deck!
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 1.02, 1.52);
    bowGroup.add(new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.18, 0.16, 0.1)), redMat));
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.16, 0.055, 10, 20)), redMat);
      loop.scale.set(1.2, 0.78, 0.55);
      loop.position.set(s * 0.21, 0.04, 0.01);
      loop.rotation.z = s * 0.32;
      bowGroup.add(loop);

      const tail = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.12, 0.36, 0.045)), redMat);
      tail.position.set(s * 0.12, -0.21, -0.01);
      tail.rotation.z = s * 0.3;
      bowGroup.add(tail);
    }
    designGroup.add(bowGroup);

    // --- UPPER DECK (smooth pure-white snow tier) ---
    const upperCyl = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.98, 0.98, 0.68, 72)), whiteMat);
    upperCyl.position.y = 1.71;
    upperCyl.castShadow = true;
    upperCyl.receiveShadow = true;
    designGroup.add(upperCyl);

    // Piped emerald-green beaded garland collar joining lower & upper decks
    const collarGeo = dTrack(new THREE.SphereGeometry(0.068, 10, 8));
    collarGeo.scale(1.1, 0.76, 0.92);
    const cCount = 34;
    const collar = new THREE.InstancedMesh(collarGeo, greenMat, cCount);
    const berryGeo = dTrack(new THREE.SphereGeometry(0.036, 8, 6));
    const berryInst = new THREE.InstancedMesh(berryGeo, redMat, cCount / 2);
    let bIdx = 0;
    for (let i = 0; i < cCount; i++) {
      const a = (i / cCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 1.0, 1.4, Math.sin(a) * 1.0);
      dummy.rotation.set(0, -a, 0.25);
      dummy.scale.setScalar(0.95 + (i % 2) * 0.08);
      dummy.updateMatrix();
      collar.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0) {
        dummy.position.set(Math.cos(a) * 1.045, 1.42, Math.sin(a) * 1.045);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        berryInst.setMatrixAt(bIdx++, dummy.matrix);
      }
    }
    collar.instanceMatrix.needsUpdate = true;
    berryInst.instanceMatrix.needsUpdate = true;
    collar.computeBoundingSphere();
    berryInst.computeBoundingSphere();
    designGroup.add(collar, berryInst);

    const topY = surfaceHeightAt('bear', 0);

    // --- Hero Sculpted Green Fondant Christmas Tree centered slightly back inside Reindeer track ---
    const treeGroup = new THREE.Group();
    treeGroup.position.set(0.0, topY, -0.1);
    treeGroup.scale.setScalar(0.84);
    for (let t = 0; t < 5; t++) {
      const f = t / 4;
      const tierGeo = dTrack(new THREE.ConeGeometry(0.42 * (1 - f * 0.56), 0.3, 14));
      const tier = new THREE.Mesh(tierGeo, greenMat);
      tier.position.y = 0.17 + t * 0.195;
      tier.castShadow = true;
      treeGroup.add(tier);
    }
    const treeStar = new THREE.Mesh(
      dTrack(
        new THREE.ExtrudeGeometry(createStarShape(0.145, 0.065, 5), {
          depth: 0.036,
          bevelEnabled: true,
          bevelThickness: 0.014,
          bevelSize: 0.011,
          bevelSegments: 2,
        })
      ),
      giltMat
    );
    treeStar.position.set(0, 1.18, -0.02);
    treeGroup.add(treeStar);

    const baubleGeo = dTrack(new THREE.SphereGeometry(0.034, 10, 8));
    for (let b = 0; b < 10; b++) {
      const a = b * 1.45;
      const h = 0.2 + (b / 10) * 0.65;
      const rad = 0.33 * (1 - (h - 0.16) / 0.96);
      const bm = new THREE.Mesh(baubleGeo, b % 2 === 0 ? redMat : giltMat);
      bm.position.set(Math.cos(a) * rad, h, Math.sin(a) * rad);
      treeGroup.add(bm);
    }
    designGroup.add(treeGroup);

    // --- Wrapped Fondant Gift Boxes nestled snugly inside track beside Tree ---
    const addGift = (x: number, z: number, w: number, h: number, d: number, boxMat: THREE.Material, ribMat: THREE.Material) => {
      const gg = new THREE.Group();
      gg.position.set(x, topY + h * 0.5, z);
      gg.rotation.y = x > 0 ? -0.35 : 0.2;
      const box = new THREE.Mesh(dTrack(new THREE.BoxGeometry(w, h, d)), boxMat);
      box.castShadow = true;
      gg.add(box);
      const r1 = new THREE.Mesh(dTrack(new THREE.BoxGeometry(w + 0.014, h + 0.014, 0.032)), ribMat);
      const r2 = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.032, h + 0.014, d + 0.014)), ribMat);
      gg.add(r1, r2);
      designGroup.add(gg);
    };
    addGift(0.28, 0.14, 0.16, 0.14, 0.15, redMat, giltMat);
    addGift(-0.26, 0.12, 0.14, 0.17, 0.14, whiteMat, greenMat);

    // --- Jolly Sculpted Fondant Santa Claus waving in front of the Christmas Tree ---
    const santaSuitMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xc92522, roughness: 0.56 }));
    const santaBootMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x1d1a19, roughness: 0.36 }));
    const santaSkinMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf1c2a0, roughness: 0.62 }));
    const santaCheekMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xe38a82, roughness: 0.68 }));
    const santaFurMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xfbf7f0, roughness: 0.82 }));
    const santaSackMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x8f5b3a, roughness: 0.8 }));

    const santaGroup = new THREE.Group();
    santaGroup.position.set(0.0, topY, 0.36);

    // Sturdy black boots & short red trousers grounded flush on the snow deck
    for (const s of [-1, 1]) {
      const boot = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.036, 10, 8)), santaBootMat);
      boot.scale.set(0.9, 0.68, 1.38);
      boot.position.set(s * 0.048, 0.024, 0.015);
      boot.castShadow = true;
      santaGroup.add(boot);

      const leg = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.034, 0.032, 0.095, 10)), santaSuitMat);
      leg.position.set(s * 0.048, 0.082, 0.0);
      leg.castShadow = true;
      santaGroup.add(leg);
    }

    // Round jolly red coat torso
    const coat = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.108, 16, 14)), santaSuitMat);
    coat.scale.set(1.02, 1.08, 0.9);
    coat.position.set(0, 0.21, 0);
    coat.castShadow = true;
    santaGroup.add(coat);

    // Plush white fur coat hem & vertical front trim
    const furHem = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.095, 0.024, 8, 22)), santaFurMat);
    furHem.rotation.x = Math.PI / 2;
    furHem.scale.set(1.02, 0.9, 1);
    furHem.position.set(0, 0.132, 0);
    santaGroup.add(furHem);

    const coatTrim = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.032, 0.155, 0.024)), santaFurMat);
    coatTrim.position.set(0, 0.215, 0.088);
    santaGroup.add(coatTrim);

    // Wide black belt & gleaming brushed-gold buckle
    const belt = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.102, 0.016, 8, 24)), santaBootMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.02, 0.92, 1);
    belt.position.set(0, 0.198, 0);
    santaGroup.add(belt);

    const buckle = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.056, 0.046, 0.022)), giltMat);
    buckle.position.set(0, 0.198, 0.095);
    santaGroup.add(buckle);

    const buckleInner = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.032, 0.024, 0.025)), santaBootMat);
    buckleInner.position.set(0, 0.198, 0.096);
    santaGroup.add(buckleInner);

    // Left arm tucked gently beside a tied gift sack resting on the snow
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.098, 0.265, 0.0);
    leftArm.rotation.z = -0.52;
    const lSleeve = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.028, 0.025, 0.12, 10)), santaSuitMat);
    lSleeve.position.y = -0.05;
    lSleeve.castShadow = true;
    leftArm.add(lSleeve);
    const lCuff = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.026, 0.011, 8, 14)), santaFurMat);
    lCuff.rotation.x = Math.PI / 2;
    lCuff.position.y = -0.106;
    leftArm.add(lCuff);
    const lMitten = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.025, 10, 8)), greenMat);
    lMitten.position.y = -0.128;
    leftArm.add(lMitten);
    santaGroup.add(leftArm);

    // Cozy toy sack resting flush beside Santa's left boot
    const sackGroup = new THREE.Group();
    sackGroup.position.set(-0.155, 0.068, 0.032);
    const sackBody = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.072, 12, 10)), santaSackMat);
    sackBody.scale.set(0.95, 1.05, 0.88);
    sackBody.castShadow = true;
    sackGroup.add(sackBody);
    const sackTie = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.03, 0.008, 6, 14)), giltMat);
    sackTie.rotation.x = Math.PI / 2;
    sackTie.position.y = 0.064;
    sackGroup.add(sackTie);
    const sackTop = new THREE.Mesh(dTrack(new THREE.ConeGeometry(0.036, 0.045, 10)), santaSackMat);
    sackTop.rotation.x = Math.PI;
    sackTop.position.y = 0.088;
    sackGroup.add(sackTop);
    santaGroup.add(sackGroup);

    // Right arm raised joyfully in a friendly animated wave!
    const rightArm = new THREE.Group();
    rightArm.position.set(0.098, 0.27, 0.01);
    rightArm.rotation.z = 2.25;
    rightArm.rotation.x = -0.18;
    const rSleeve = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.028, 0.025, 0.12, 10)), santaSuitMat);
    rSleeve.position.y = -0.052;
    rSleeve.castShadow = true;
    rightArm.add(rSleeve);
    const rCuff = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.026, 0.011, 8, 14)), santaFurMat);
    rCuff.rotation.x = Math.PI / 2;
    rCuff.position.y = -0.108;
    rightArm.add(rCuff);
    const rMitten = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.026, 10, 8)), greenMat);
    rMitten.position.y = -0.132;
    rightArm.add(rMitten);
    santaGroup.add(rightArm);
    activeSantaWaveArm = rightArm;

    // Warm rosy head, eyes, cheeks, button nose, mustache & fluffy layered beard
    const santaHead = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.074, 16, 14)), santaSkinMat);
    santaHead.position.set(0, 0.352, 0.008);
    santaHead.castShadow = true;
    santaGroup.add(santaHead);

    const santaNose = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.017, 10, 8)), santaCheekMat);
    santaNose.position.set(0, 0.348, 0.079);
    santaGroup.add(santaNose);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.01, 8, 8)), eyeMat);
      eye.position.set(s * 0.026, 0.366, 0.071);
      santaGroup.add(eye);

      const cheek = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.015, 8, 6)), santaCheekMat);
      cheek.scale.set(1.15, 0.72, 0.45);
      cheek.position.set(s * 0.042, 0.346, 0.062);
      santaGroup.add(cheek);

      const stache = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.028, 10, 8)), santaFurMat);
      stache.scale.set(1.25, 0.56, 0.65);
      stache.position.set(s * 0.025, 0.326, 0.072);
      stache.rotation.z = s * -0.28;
      santaGroup.add(stache);
    }

    const beardMain = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.072, 14, 12)), santaFurMat);
    beardMain.scale.set(1.06, 1.18, 0.72);
    beardMain.position.set(0, 0.285, 0.048);
    beardMain.castShadow = true;
    santaGroup.add(beardMain);

    const beardTip = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.042, 10, 8)), santaFurMat);
    beardTip.scale.set(0.95, 1.1, 0.7);
    beardTip.position.set(0, 0.228, 0.072);
    santaGroup.add(beardTip);

    // Classic droopy Santa hat with plush white brim & pom-pom
    const hatBrim = new THREE.Mesh(dTrack(new THREE.TorusGeometry(0.074, 0.021, 8, 22)), santaFurMat);
    hatBrim.rotation.x = Math.PI / 2 - 0.14;
    hatBrim.position.set(0, 0.402, 0.004);
    santaGroup.add(hatBrim);

    const hatBase = new THREE.Mesh(dTrack(new THREE.ConeGeometry(0.072, 0.125, 14)), santaSuitMat);
    hatBase.position.set(0.006, 0.456, -0.006);
    hatBase.rotation.z = -0.2;
    hatBase.rotation.x = -0.18;
    hatBase.castShadow = true;
    santaGroup.add(hatBase);

    const hatDrop = new THREE.Mesh(dTrack(new THREE.ConeGeometry(0.036, 0.095, 10)), santaSuitMat);
    hatDrop.position.set(0.045, 0.482, -0.028);
    hatDrop.rotation.z = -1.25;
    hatDrop.rotation.x = -0.24;
    santaGroup.add(hatDrop);

    const pomPom = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.024, 10, 8)), santaFurMat);
    pomPom.position.set(0.088, 0.464, -0.036);
    santaGroup.add(pomPom);

    // Generous invisible hitbox so clicking Santa on the cake feels effortless
    const santaHitGeo = dTrack(new THREE.CylinderGeometry(0.18, 0.18, 0.56, 10));
    const santaHitMat = dTrack(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const santaHitMesh = new THREE.Mesh(santaHitGeo, santaHitMat);
    santaHitMesh.position.set(0, 0.28, 0.02);
    santaGroup.add(santaHitMesh);
    activeSantaGroup = santaGroup;
    activeSantaBaseY = topY;
    activeSantaHitMesh = santaHitMesh;

    designGroup.add(santaGroup);

    // --- Trio of Animated Christmas Reindeer running merrily around the Upper Deck! ---
    const deerFurMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x9b643b, roughness: 0.72 }));
    const deerDarkMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.76 }));
    const rudolphNoseMat = dTrack(
      new THREE.MeshStandardMaterial({
        color: 0xe62e2d,
        emissive: new THREE.Color(0xff3b30),
        emissiveIntensity: 0.85,
        roughness: 0.25,
      })
    );
    const antlerMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.68 }));

    const torsoGeo = dTrack(new THREE.SphereGeometry(0.115, 14, 12)).scale(0.88, 0.76, 1.48);
    const neckGeo = dTrack(new THREE.CylinderGeometry(0.044, 0.06, 0.16, 10));
    const headGeo = dTrack(new THREE.SphereGeometry(0.068, 12, 10)).scale(0.84, 0.82, 1.32);
    const earGeo = dTrack(new THREE.ConeGeometry(0.024, 0.072, 6));
    const legGeo = dTrack(new THREE.CylinderGeometry(0.02, 0.014, 0.15, 8));
    const tailGeo = dTrack(new THREE.SphereGeometry(0.032, 8, 6));
    const noseGeo = dTrack(new THREE.SphereGeometry(0.022, 10, 8));
    const deerEyeGeo = dTrack(new THREE.SphereGeometry(0.013, 8, 8));
    const antlerStemGeo = dTrack(new THREE.CylinderGeometry(0.008, 0.011, 0.14, 6));
    const antlerForkGeo = dTrack(new THREE.CylinderGeometry(0.006, 0.008, 0.08, 6));
    const scarfGeo = dTrack(new THREE.TorusGeometry(0.06, 0.018, 8, 16)).rotateX(Math.PI / 2);
    const bellGeo = dTrack(new THREE.SphereGeometry(0.02, 8, 8));

    const deerCount = 3;
    for (let d = 0; d < deerCount; d++) {
      const isRudolph = d === 0;
      const pivot = new THREE.Group();
      const body = new THREE.Group();

      // Torso (local +Z faces forward along tangent of circle)
      const torso = new THREE.Mesh(torsoGeo, deerFurMat);
      torso.position.set(0, 0.175, 0);
      torso.castShadow = true;
      body.add(torso);

      // Cute fluffy white tail tuft
      const tail = new THREE.Mesh(tailGeo, bearSnoutMat);
      tail.position.set(0, 0.21, -0.17);
      body.add(tail);

      // Graceful upright neck
      const neck = new THREE.Mesh(neckGeo, deerFurMat);
      neck.position.set(0, 0.265, 0.12);
      neck.rotation.x = 0.34;
      body.add(neck);

      // Festive crimson Christmas collar + tiny gold sleigh bell
      const scarf = new THREE.Mesh(scarfGeo, redMat);
      scarf.position.set(0, 0.235, 0.12);
      scarf.rotation.x = 0.3;
      body.add(scarf);
      const bell = new THREE.Mesh(bellGeo, giltMat);
      bell.position.set(0, 0.215, 0.175);
      body.add(bell);

      // Head + snout
      const head = new THREE.Mesh(headGeo, deerFurMat);
      head.position.set(0, 0.345, 0.185);
      head.castShadow = true;
      body.add(head);

      // Nose (Rudolph glows bright festive red!)
      const nose = new THREE.Mesh(noseGeo, isRudolph ? rudolphNoseMat : deerDarkMat);
      nose.position.set(0, 0.342, 0.27);
      body.add(nose);

      // Eyes, ears & branching antlers
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(deerEyeGeo, eyeMat);
        eye.position.set(s * 0.044, 0.365, 0.22);
        body.add(eye);

        const ear = new THREE.Mesh(earGeo, deerFurMat);
        ear.position.set(s * 0.055, 0.395, 0.145);
        ear.rotation.z = s * -0.58;
        ear.rotation.x = -0.35;
        body.add(ear);

        const stem = new THREE.Mesh(antlerStemGeo, antlerMat);
        stem.position.set(s * 0.036, 0.45, 0.155);
        stem.rotation.z = s * -0.34;
        stem.rotation.x = -0.22;
        body.add(stem);

        const fork = new THREE.Mesh(antlerForkGeo, antlerMat);
        fork.position.set(s * 0.068, 0.47, 0.145);
        fork.rotation.z = s * -0.82;
        body.add(fork);
      }

      // Four articulated legs for lively prancing gallop animation
      const legs: THREE.Mesh[] = [];
      const legOffsets: [number, number][] = [
        [-0.055, 0.095],
        [0.055, 0.095],
        [-0.055, -0.095],
        [0.055, -0.095],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(legGeo, deerDarkMat);
        leg.position.set(lx, 0.085, lz);
        leg.castShadow = true;
        body.add(leg);
        legs.push(leg);
      }

      // Cute miniature waving Swedish national flag strapped onto each reindeer's back
      const miniPoleMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xe6cda0, roughness: 0.72 }));
      const miniPole = new THREE.Mesh(
        dTrack(new THREE.CylinderGeometry(0.006, 0.005, 0.28, 8)),
        miniPoleMat
      );
      miniPole.position.set(0, 0.34, -0.02);
      miniPole.rotation.x = -0.14;
      body.add(miniPole);

      const miniFinial = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.011, 8, 6)), giltMat);
      miniFinial.position.set(0, 0.48, -0.039);
      body.add(miniFinial);

      const mfW = 0.22;
      const mfH = 0.138; // exact 16:10 official Swedish flag proportion
      const miniFlagGeo = dTrack(new THREE.PlaneGeometry(mfW, mfH, 8, 4));
      // Translate so hoist attaches to pole and cloth trails backwards along -Z
      miniFlagGeo.rotateY(Math.PI / 2);
      miniFlagGeo.translate(0, 0, -mfW * 0.5);
      const miniFlagBase = new Float32Array(miniFlagGeo.attributes.position.array);
      const miniFlagMat = dTrack(
        new THREE.MeshStandardMaterial({
          map: textures.swedishFlag,
          roughness: 0.72,
          metalness: 0.02,
          side: THREE.DoubleSide,
        })
      );
      const miniFlag = new THREE.Mesh(miniFlagGeo, miniFlagMat);
      miniFlag.position.set(0, 0.4, -0.03);
      body.add(miniFlag);

      pivot.add(body);
      designGroup.add(pivot);

      activeReindeer.push({
        pivot,
        body,
        legs,
        miniFlagGeo,
        miniFlagBase,
        baseAngle: (d / deerCount) * Math.PI * 2,
        radius: 0.69,
        baseY: topY,
        phase: d * 1.45,
      });
    }

    // --- Small Waving Swedish National Flag nestled right beside central tree ---
    addSwedishFlag(-0.24, topY - 0.03, -0.28, 0.18, 1.18);

    // --- Beveled Brushed-Gold Sign Plaque: "Happy Birthday Mengxi" ---
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(0, 1.76, 1.015);
    plaqueGroup.rotation.x = -0.14; // tilted gently upward toward viewer & candlelight

    const plaqueFrameMat = dTrack(
      new THREE.MeshStandardMaterial({ color: 0xc99c42, metalness: 0.92, roughness: 0.22 })
    );
    const plaqueFaceMat = dTrack(
      new THREE.MeshStandardMaterial({
        map: textures.mengxiGoldSign,
        metalness: 0.68,
        roughness: 0.28,
        emissive: new THREE.Color(0x6b4b12),
        emissiveIntensity: 0.14,
      })
    );
    const plaqueBacking = new THREE.Mesh(
      dTrack(new THREE.BoxGeometry(0.98, 0.43, 0.036)),
      [plaqueFrameMat, plaqueFrameMat, plaqueFrameMat, plaqueFrameMat, plaqueFaceMat, plaqueFrameMat]
    );
    plaqueBacking.castShadow = true;
    plaqueGroup.add(plaqueBacking);

    // Slender gold bezel collar framing the plaque
    const bezelTrim = new THREE.Mesh(
      dTrack(new THREE.BoxGeometry(1.015, 0.465, 0.018)),
      plaqueFrameMat
    );
    bezelTrim.position.z = -0.012;
    plaqueGroup.add(bezelTrim);

    // Twin short gold support pins anchoring the sign cleanly into the lower deck edge
    for (const px of [-0.28, 0.28]) {
      const pin = new THREE.Mesh(
        dTrack(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8)),
        plaqueFrameMat
      );
      pin.position.set(px, -0.32, -0.015);
      pin.rotation.x = 0.14;
      plaqueGroup.add(pin);
    }

    designGroup.add(plaqueGroup);
  }

  // =========================================================================
  // DESIGN 4: WINTER GINGERBREAD VILLAGE CAKE (Reference 4)
  // =========================================================================
  function buildGingerbreadCake() {
    // Crisp snow-white cake board
    const boardMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.42 }));
    const board = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(1.88, 1.88, 0.03, 72)), boardMat);
    board.position.y = 0.625;
    board.receiveShadow = true;
    designGroup.add(board);

    // Tall ivory cream cake with subtle warm toasted crumb shading near base
    const wallMat = dTrack(new THREE.MeshStandardMaterial({ map: textures.gingerCreamWall, roughness: 0.64 }));
    const whiteIcingMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xfbf7f0, roughness: 0.56 }));
    const berryDripMat = dTrack(
      new THREE.MeshPhysicalMaterial({ color: 0x9b2426, roughness: 0.16, clearcoat: 0.94, clearcoatRoughness: 0.08 })
    );
    const cookieMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xa66434, roughness: 0.84 }));
    const treeCookieMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x1e5638, roughness: 0.72 }));
    const redMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xb92624, roughness: 0.46 }));

    const cylGeo = dTrack(new THREE.CylinderGeometry(1.42, 1.42, 1.06, 72));
    const cyl = new THREE.Mesh(cylGeo, [wallMat, whiteIcingMat, whiteIcingMat]);
    cyl.position.y = 1.155;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    designGroup.add(cyl);

    // Glossy crimson/berry drip rim around top edge
    const dripRing = new THREE.Mesh(
      dTrack(new THREE.TorusGeometry(1.42, 0.038, 10, 72)).rotateX(Math.PI / 2),
      berryDripMat
    );
    dripRing.position.y = 1.67;
    designGroup.add(dripRing);

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const len = 0.16 + Math.abs(Math.sin(i * 2.3)) * 0.24;
      const drip = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.028, 0.036, len, 10)), berryDripMat);
      drip.position.set(Math.cos(a) * 1.43, 1.67 - len * 0.5, Math.sin(a) * 1.43);
      designGroup.add(drip);
      const drop = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.038, 10, 8)), berryDripMat);
      drop.position.set(Math.cos(a) * 1.43, 1.67 - len, Math.sin(a) * 1.43);
      designGroup.add(drop);
    }

    // Striped red & white horizontal candy ribbon band hugging lower cake wall
    const bandMat = dTrack(new THREE.MeshStandardMaterial({ map: textures.gingerRibbon, roughness: 0.62 }));
    const band = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(1.432, 1.432, 0.26, 72, 1, true)), bandMat);
    band.position.y = 0.82;
    designGroup.add(band);

    // Subtle plowed lane track around the white cake board perimeter
    const laneGeo = dTrack(new THREE.RingGeometry(1.50, 1.82, 96));
    laneGeo.rotateX(-Math.PI / 2);
    const laneMat = dTrack(
      new THREE.MeshStandardMaterial({
        color: 0xe6e0d4,
        roughness: 0.9,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
    );
    const lane = new THREE.Mesh(laneGeo, laneMat);
    lane.position.y = 0.641;
    lane.receiveShadow = true;
    designGroup.add(lane);

    // Sculpted 3D holiday snowplow driving smoothly around the cake board perimeter
    const plowOrbitRadius = 1.66;
    const plowBaseY = 0.64; // Flush on top of white cake board (y=0.625, h=0.03)
    const plowStartAngle = 1.72; // Starts right in the front-left showcase zone

    const plowPivot = new THREE.Group();
    plowPivot.name = 'HolidaySnowplow';
    plowPivot.position.set(
      Math.cos(plowStartAngle) * plowOrbitRadius,
      plowBaseY,
      Math.sin(plowStartAngle) * plowOrbitRadius
    );
    plowPivot.rotation.y = -plowStartAngle;

    const plowBody = new THREE.Group();
    plowPivot.add(plowBody);

    const chassisMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x262426, roughness: 0.65, metalness: 0.45 }));
    const cabRedMat = dTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0xb92224,
        roughness: 0.28,
        metalness: 0.14,
        clearcoat: 0.85,
        clearcoatRoughness: 0.16,
      })
    );
    const chromeMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xe8eaee, roughness: 0.2, metalness: 0.88 }));
    const glassMat = dTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0xbfd4e6,
        roughness: 0.12,
        metalness: 0.15,
        clearcoat: 0.95,
        transparent: true,
        opacity: 0.9,
      })
    );
    const tireMat = dTrack(new THREE.MeshStandardMaterial({ color: 0x1e1d1f, roughness: 0.88 }));
    const bladeYellowMat = dTrack(
      new THREE.MeshPhysicalMaterial({
        color: 0xe8a820,
        roughness: 0.34,
        metalness: 0.28,
        clearcoat: 0.55,
      })
    );
    const markerOrangeMat = dTrack(
      new THREE.MeshStandardMaterial({
        color: 0xf05a1e,
        emissive: 0xd94814,
        emissiveIntensity: 0.4,
        roughness: 0.35,
      })
    );
    const headlightMat = dTrack(
      new THREE.MeshStandardMaterial({
        color: 0xfff4d4,
        emissive: 0xffd98a,
        emissiveIntensity: 1.9,
        roughness: 0.15,
      })
    );
    const tailLightMat = dTrack(
      new THREE.MeshStandardMaterial({
        color: 0xff3b2f,
        emissive: 0xe81c16,
        emissiveIntensity: 1.25,
        roughness: 0.2,
      })
    );
    const beaconMat = dTrack(
      new THREE.MeshStandardMaterial({
        color: 0xffaa22,
        emissive: 0xff8c10,
        emissiveIntensity: 1.4,
        roughness: 0.18,
        transparent: true,
        opacity: 0.92,
      })
    );
    const snowMat = dTrack(new THREE.MeshStandardMaterial({ color: 0xf8f6f2, roughness: 0.86 }));

    // Dark steel chassis & bumpers (+Z is forward along orbit tangent, +X points outward)
    const frame = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.145, 0.042, 0.44)), chassisMat);
    frame.position.set(0, 0.088, 0.0);
    frame.castShadow = true;
    plowBody.add(frame);

    const rearBumper = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.21, 0.03, 0.028)), chromeMat);
    rearBumper.position.set(0, 0.09, -0.232);
    plowBody.add(rearBumper);

    const frontBumper = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.205, 0.032, 0.03)), chromeMat);
    frontBumper.position.set(0, 0.092, 0.225);
    plowBody.add(frontBumper);

    // Subtle wheel-arch fenders & running boards
    for (const sx of [-1, 1]) {
      const step = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.032, 0.012, 0.14)), chassisMat);
      step.position.set(sx * 0.098, 0.072, 0.02);
      plowBody.add(step);
    }

    // Crimson rear flatbed + side rails (holds snow pile & mini holiday pine)
    const bedFloor = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.195, 0.055, 0.22)), cabRedMat);
    bedFloor.position.set(0, 0.125, -0.108);
    bedFloor.castShadow = true;
    plowBody.add(bedFloor);

    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.022, 0.068, 0.215)), cabRedMat);
      sideWall.position.set(sx * 0.088, 0.165, -0.108);
      sideWall.castShadow = true;
      plowBody.add(sideWall);

      const topRail = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.024, 0.012, 0.218)), chromeMat);
      topRail.position.set(sx * 0.088, 0.202, -0.108);
      plowBody.add(topRail);

      const tailLamp = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.028, 0.022, 0.012)), tailLightMat);
      tailLamp.position.set(sx * 0.072, 0.132, -0.222);
      plowBody.add(tailLamp);
    }
    const tailgate = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.192, 0.068, 0.02)), cabRedMat);
    tailgate.position.set(0, 0.165, -0.21);
    tailgate.castShadow = true;
    plowBody.add(tailgate);

    // Snow/salt mound inside bed + festive tilted mini pine tree tied in bed
    const bedSnow = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.095, 14, 10)), snowMat);
    bedSnow.scale.set(0.84, 0.42, 0.96);
    bedSnow.position.set(0, 0.172, -0.105);
    plowBody.add(bedSnow);

    const miniTree = new THREE.Group();
    miniTree.position.set(0, 0.185, -0.115);
    miniTree.rotation.x = -0.34;
    for (let t = 0; t < 3; t++) {
      const tier = new THREE.Mesh(
        dTrack(new THREE.ConeGeometry(0.072 - t * 0.017, 0.11 - t * 0.012, 8)),
        treeCookieMat
      );
      tier.position.y = 0.045 + t * 0.062;
      tier.castShadow = true;
      miniTree.add(tier);

      const frost = new THREE.Mesh(
        dTrack(new THREE.ConeGeometry(0.056 - t * 0.013, 0.036, 8)),
        snowMat
      );
      frost.position.y = 0.078 + t * 0.062;
      miniTree.add(frost);
    }
    plowBody.add(miniTree);

    // Sculpted crimson cab & hood (extruded side profile for vintage rounded curve)
    const cabLower = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.19, 0.095, 0.125)), cabRedMat);
    cabLower.position.set(0, 0.145, 0.052);
    cabLower.castShadow = true;
    plowBody.add(cabLower);

    const cabUpper = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.176, 0.115, 0.11)), cabRedMat);
    cabUpper.position.set(0, 0.242, 0.045);
    cabUpper.castShadow = true;
    plowBody.add(cabUpper);

    const cabRoof = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.182, 0.022, 0.122)), cabRedMat);
    cabRoof.position.set(0, 0.302, 0.045);
    cabRoof.castShadow = true;
    plowBody.add(cabRoof);

    // Subtle snow dusting on cab roof
    const roofSnow = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.156, 0.012, 0.095)), snowMat);
    roofSnow.position.set(0, 0.317, 0.042);
    plowBody.add(roofSnow);

    // Hood with rounded nose
    const hood = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.168, 0.088, 0.118)), cabRedMat);
    hood.position.set(0, 0.146, 0.162);
    hood.castShadow = true;
    plowBody.add(hood);

    const hoodTop = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.082, 0.082, 0.116, 16)).rotateX(Math.PI / 2),
      cabRedMat
    );
    hoodTop.scale.set(1.0, 0.28, 1.0);
    hoodTop.position.set(0, 0.19, 0.16);
    plowBody.add(hoodTop);

    // Chrome front grille & horizontal slats
    const grille = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.106, 0.064, 0.014)), chassisMat);
    grille.position.set(0, 0.146, 0.22);
    plowBody.add(grille);
    for (let g = -1; g <= 1; g++) {
      const slat = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.098, 0.008, 0.016)), chromeMat);
      slat.position.set(0, 0.146 + g * 0.018, 0.222);
      plowBody.add(slat);
    }

    // Wraparound windows (windshield, side windows, rear window)
    const windshield = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.154, 0.082, 0.012)), glassMat);
    windshield.position.set(0, 0.242, 0.099);
    windshield.rotation.x = -0.14;
    plowBody.add(windshield);

    const rearWin = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.132, 0.068, 0.01)), glassMat);
    rearWin.position.set(0, 0.244, -0.011);
    plowBody.add(rearWin);

    for (const sx of [-1, 1]) {
      const sideWin = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.012, 0.072, 0.08)), glassMat);
      sideWin.position.set(sx * 0.086, 0.242, 0.048);
      plowBody.add(sideWin);

      // Tiny side mirror on arm
      const mirror = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.018, 0.028, 0.01)), chromeMat);
      mirror.position.set(sx * 0.108, 0.225, 0.084);
      plowBody.add(mirror);
    }

    // Twin glowing warm headlights + soft light-beam cones shining forward onto board
    const beamMat = dTrack(
      new THREE.MeshBasicMaterial({
        color: 0xffe8b0,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    for (const sx of [-1, 1]) {
      const bezel = new THREE.Mesh(
        dTrack(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 12)).rotateX(Math.PI / 2),
        chromeMat
      );
      bezel.position.set(sx * 0.068, 0.148, 0.22);
      plowBody.add(bezel);

      const lens = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.017, 10, 8)), headlightMat);
      lens.scale.set(1, 1, 0.5);
      lens.position.set(sx * 0.068, 0.148, 0.229);
      plowBody.add(lens);

      const beamGeo = dTrack(new THREE.ConeGeometry(0.095, 0.34, 16, 1, true));
      beamGeo.translate(0, -0.17, 0);
      beamGeo.rotateX(-Math.PI / 2 + 0.16);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(sx * 0.068, 0.148, 0.232);
      plowBody.add(beam);
    }

    // Flashing / rotating amber roof beacon
    const beaconBase = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.024, 0.028, 0.016, 14)), chromeMat);
    beaconBase.position.set(0, 0.324, 0.048);
    plowBody.add(beaconBase);

    const beaconDome = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.019, 0.022, 0.036, 14)), beaconMat);
    beaconDome.position.set(0, 0.348, 0.048);
    plowBody.add(beaconDome);

    const beaconCap = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.019, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), beaconMat);
    beaconCap.position.set(0, 0.366, 0.048);
    plowBody.add(beaconCap);

    const beaconSpinner = new THREE.Group();
    beaconSpinner.position.set(0, 0.348, 0.048);
    const reflector = new THREE.Mesh(
      dTrack(new THREE.BoxGeometry(0.026, 0.022, 0.009)),
      dTrack(new THREE.MeshBasicMaterial({ color: 0xfff0c0 }))
    );
    reflector.position.z = 0.004;
    beaconSpinner.add(reflector);
    plowBody.add(beaconSpinner);

    // 4 chunky rotating wheels grounded flush at local y = 0.0
    const wheelRadius = 0.062;
    const wheels: THREE.Group[] = [];
    const wheelCoords: [number, number][] = [
      [-0.098, 0.142],
      [0.098, 0.142],
      [-0.098, -0.125],
      [0.098, -0.125],
    ];
    for (const [wx, wz] of wheelCoords) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, wheelRadius, wz);

      const tire = new THREE.Mesh(
        dTrack(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.046, 20)).rotateZ(Math.PI / 2),
        tireMat
      );
      tire.castShadow = true;
      wGroup.add(tire);

      const rim = new THREE.Mesh(
        dTrack(new THREE.CylinderGeometry(wheelRadius * 0.56, wheelRadius * 0.56, 0.05, 14)).rotateZ(Math.PI / 2),
        chromeMat
      );
      wGroup.add(rim);

      const lug = new THREE.Mesh(
        dTrack(new THREE.BoxGeometry(0.054, 0.012, 0.046)),
        chassisMat
      );
      wGroup.add(lug);

      plowBody.add(wGroup);
      wheels.push(wGroup);
    }

    // Twin hydraulic steel push arms connecting front frame to snowplow blade
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.018, 0.018, 0.135)), chassisMat);
      arm.position.set(sx * 0.062, 0.072, 0.27);
      arm.rotation.y = sx * 0.12;
      plowBody.add(arm);
    }
    const liftCylinder = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.011, 0.013, 0.095, 10)).rotateX(0.45),
      chromeMat
    );
    liftCylinder.position.set(0, 0.115, 0.268);
    plowBody.add(liftCylinder);

    // Iconic curved concave yellow front snowplow blade angled to push snow outward (+X)
    const bladePivot = new THREE.Group();
    bladePivot.position.set(0, 0.008, 0.325);
    bladePivot.rotation.y = 0.26; // Inner (-X) leads forward, outer (+X) trails back to throw snow off rim
    plowBody.add(bladePivot);

    const bladeProfile = new THREE.Shape();
    bladeProfile.moveTo(0.0, 0.0);
    bladeProfile.lineTo(0.018, 0.0);
    bladeProfile.quadraticCurveTo(-0.022, 0.065, 0.022, 0.138);
    bladeProfile.lineTo(0.006, 0.146);
    bladeProfile.quadraticCurveTo(-0.042, 0.068, 0.0, 0.0);

    const bladeWidth = 0.305;
    const bladeGeo = dTrack(
      new THREE.ExtrudeGeometry(bladeProfile, {
        depth: bladeWidth,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.003,
        bevelSegments: 2,
        curveSegments: 16,
      })
    );
    // Align extruded width along local X and scoop facing +Z
    bladeGeo.translate(0, 0, -bladeWidth * 0.5);
    bladeGeo.rotateY(-Math.PI / 2);

    const bladeMesh = new THREE.Mesh(bladeGeo, bladeYellowMat);
    bladeMesh.castShadow = true;
    bladePivot.add(bladeMesh);

    // Hardened dark steel scraper edge along bottom of blade
    const scraper = new THREE.Mesh(dTrack(new THREE.BoxGeometry(bladeWidth + 0.008, 0.014, 0.018)), chassisMat);
    scraper.position.set(0, 0.006, 0.008);
    bladePivot.add(scraper);

    // Vertical stiffening ribs behind yellow blade
    for (const rx of [-0.09, 0, 0.09]) {
      const rib = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.014, 0.115, 0.026)), chassisMat);
      rib.position.set(rx, 0.068, -0.024);
      bladePivot.add(rib);
    }

    // Bright orange corner safety marker wands rising from blade ends
    for (const sx of [-1, 1]) {
      const wand = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 8)), markerOrangeMat);
      wand.position.set(sx * (bladeWidth * 0.5 + 0.002), 0.19, 0.012);
      bladePivot.add(wand);

      const wandTip = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.008, 8, 6)), markerOrangeMat);
      wandTip.position.set(sx * (bladeWidth * 0.5 + 0.002), 0.246, 0.012);
      bladePivot.add(wandTip);
    }

    // Fresh curled white snow bank rolling along the front face of the angled blade
    const snowRoll = new THREE.Mesh(
      dTrack(new THREE.CylinderGeometry(0.022, 0.036, bladeWidth * 0.92, 12)).rotateZ(Math.PI / 2),
      snowMat
    );
    snowRoll.position.set(0.015, 0.028, 0.026);
    bladePivot.add(snowRoll);

    // Tiny animated snow spray puffs peeling off the outer trailing blade edge
    const snowPuffs: AnimatedSnowplow['snowPuffs'] = [];
    for (let p = 0; p < 5; p++) {
      const puff = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.016 + (p % 2) * 0.006, 8, 6)), snowMat);
      const bx = 0.155 + p * 0.018;
      const by = 0.026 + (p % 3) * 0.014;
      const bz = 0.295 - p * 0.028;
      puff.position.set(bx, by, bz);
      plowPivot.add(puff);
      snowPuffs.push({ mesh: puff, phase: p * 1.25, baseX: bx, baseY: by, baseZ: bz });
    }

    designGroup.add(plowPivot);
    activeSnowplow = {
      pivot: plowPivot,
      body: plowBody,
      wheels,
      beaconMat,
      beaconSpinner,
      snowPuffs,
      orbitRadius: plowOrbitRadius,
      baseY: plowBaseY,
      startAngle: plowStartAngle,
    };

    const topY = surfaceHeightAt('gingerbread', 0);

    // --- Centerpiece Gingerbread House with Red Roof, Glowing Window & Chimney ---
    const house = new THREE.Group();
    house.position.set(0.0, topY, -0.2);
    const walls = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.64, 0.48, 0.48)), cookieMat);
    walls.position.y = 0.24;
    walls.castShadow = true;
    house.add(walls);

    // Pitched snowy red roof
    const roofGeo = dTrack(new THREE.ConeGeometry(0.54, 0.38, 4));
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.scale(1.18, 1.0, 0.92);
    const roof = new THREE.Mesh(roofGeo, redMat);
    roof.position.y = 0.64;
    roof.castShadow = true;
    house.add(roof);

    // Snowy trim ridge & arched door + glowing warm window
    const chimney = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.1, 0.22, 0.1)), cookieMat);
    chimney.position.set(0.18, 0.72, 0);
    house.add(chimney);
    const chimSnow = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.125, 0.05, 0.125)), whiteIcingMat);
    chimSnow.position.set(0.18, 0.835, 0);
    house.add(chimSnow);

    const door = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.18, 0.26, 0.04)), cookieMat);
    door.position.set(-0.12, 0.13, 0.24);
    house.add(door);

    const windowGlowMat = dTrack(
      new THREE.MeshStandardMaterial({
        color: 0xffe49e,
        emissive: new THREE.Color(0xffb44c),
        emissiveIntensity: 1.25,
      })
    );
    const win = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.16, 0.16, 0.04)), windowGlowMat);
    win.position.set(0.14, 0.27, 0.24);
    house.add(win);
    designGroup.add(house);

    // --- Two Frosted Cookie Christmas Trees flanking the house ---
    const addCookieTree = (x: number, z: number, sc = 1.0) => {
      const tg = new THREE.Group();
      tg.position.set(x, topY, z);
      for (let tier = 0; tier < 3; tier++) {
        const cone = new THREE.Mesh(
          dTrack(new THREE.ConeGeometry((0.26 - tier * 0.055) * sc, 0.24 * sc, 7)),
          treeCookieMat
        );
        cone.position.y = (0.16 + tier * 0.16) * sc;
        cone.castShadow = true;
        tg.add(cone);
      }
      const st = new THREE.Mesh(dTrack(new THREE.OctahedronGeometry(0.05 * sc, 0)), giltMat);
      st.position.y = 0.64 * sc;
      tg.add(st);
      designGroup.add(tg);
    };
    addCookieTree(-0.62, -0.18, 1.0);
    addCookieTree(0.58, -0.15, 1.05);

    // --- White Knitted Holiday Sweater Cookie reading "Merry Christmas" ---
    const sweater = new THREE.Group();
    sweater.position.set(-0.34, topY + 0.18, 0.34);
    sweater.rotation.y = 0.2;
    const swBody = new THREE.Mesh(
      dTrack(new THREE.BoxGeometry(0.32, 0.34, 0.06)),
      dTrack(new THREE.MeshStandardMaterial({ map: textures.sweaterFront, roughness: 0.72 }))
    );
    sweater.add(swBody);
    for (const s of [-1, 1]) {
      const sleeve = new THREE.Mesh(dTrack(new THREE.BoxGeometry(0.11, 0.24, 0.055)), whiteIcingMat);
      sleeve.position.set(s * 0.2, 0.04, 0);
      sleeve.rotation.z = s * -0.45;
      sweater.add(sleeve);
    }
    designGroup.add(sweater);

    // --- Cute Santa Hat Meringue ---
    const hat = new THREE.Group();
    hat.position.set(0.46, topY, 0.32);
    const brim = new THREE.Mesh(
      dTrack(new THREE.TorusGeometry(0.14, 0.045, 10, 20)).rotateX(Math.PI / 2),
      whiteIcingMat
    );
    brim.position.y = 0.04;
    hat.add(brim);
    const hatCone = new THREE.Mesh(dTrack(new THREE.ConeGeometry(0.14, 0.26, 16)), redMat);
    hatCone.position.y = 0.17;
    hat.add(hatCone);
    const pom = new THREE.Mesh(dTrack(new THREE.SphereGeometry(0.046, 10, 8)), whiteIcingMat);
    pom.position.y = 0.31;
    hat.add(pom);
    designGroup.add(hat);

    // --- Striped Candy-Cane Signpost reading "Merry Christmas" ---
    const signGroup = new THREE.Group();
    signGroup.position.set(-0.48, topY, -0.58);
    signGroup.rotation.y = 0.22;
    const poleMat = dTrack(new THREE.MeshStandardMaterial({ map: textures.gingerRibbon, roughness: 0.5 }));
    const pole = new THREE.Mesh(dTrack(new THREE.CylinderGeometry(0.03, 0.03, 0.96, 12)), poleMat);
    pole.position.y = 0.48;
    signGroup.add(pole);
    const plaque = new THREE.Mesh(
      dTrack(new THREE.BoxGeometry(0.58, 0.34, 0.055)),
      dTrack(new THREE.MeshStandardMaterial({ map: textures.gingerSign, roughness: 0.7 }))
    );
    plaque.position.set(0, 0.84, 0.03);
    signGroup.add(plaque);
    designGroup.add(signGroup);
  }

  function applyDesign(design: CakeDesignId) {
    currentDesign = design;
    clearDesign();
    if (design === 'gustavus') buildGustavusCake();
    else if (design === 'daisy') buildDaisyCake();
    else if (design === 'bear') buildBearTreeCake();
    else buildGingerbreadCake();
  }

  applyDesign(initialDesign);

  // --- Dynamic Radial Candle Ring (automatically adapts seat height & radius per cake!) ---
  const candleRingGroup = new THREE.Group();
  candleRingGroup.name = 'CandleRing';
  root.add(candleRingGroup);

  const bobecheProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.082, 0),
    new THREE.Vector2(0.105, 0.018),
    new THREE.Vector2(0.078, 0.03),
    new THREE.Vector2(0.064, 0.075),
    new THREE.Vector2(0.074, 0.088),
    new THREE.Vector2(0.054, 0.088),
    new THREE.Vector2(0.001, 0.035),
  ];
  const bobecheGeo = track(new THREE.LatheGeometry(bobecheProfile, 24));
  const holderPinGeo = track(new THREE.CylinderGeometry(0.012, 0.004, 0.08, 8));
  const wickGeo = track(new THREE.CylinderGeometry(0.007, 0.009, 0.095, 8));
  const emberGeo = track(new THREE.SphereGeometry(0.015, 10, 8));
  const poolGeo = track(new THREE.CircleGeometry(0.042, 24));
  poolGeo.rotateX(-Math.PI / 2);
  const hitGeo = track(new THREE.CylinderGeometry(0.19, 0.19, 0.68, 10));
  const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const hoverRingGeo = track(new THREE.RingGeometry(0.095, 0.132, 32));
  hoverRingGeo.rotateX(-Math.PI / 2);

  let candles: CandleEntry[] = [];
  const candleDisposables: { dispose: () => void }[] = [];

  function clearCandles() {
    while (candleRingGroup.children.length > 0) {
      candleRingGroup.remove(candleRingGroup.children[0]);
    }
    for (const d of candleDisposables) d.dispose();
    candleDisposables.length = 0;
    candles = [];
  }

  function rebuildCandles(count: CandleCount): CandleEntry[] {
    clearCandles();
    // Arrange neatly around perimeter so central crown stencil / tree / house stay crisp & unobstructed
    const isBearDouble = currentDesign === 'bear';
    const isGinger = currentDesign === 'gingerbread';
    const ringRadius = isBearDouble
      ? 1.24
      : isGinger
        ? 1.12
        : currentDesign === 'gustavus'
          ? 0.96
          : count === 9
            ? 0.92
            : 0.88;
    const baseHeight = isBearDouble ? 0.58 : isGinger ? 0.48 : 0.56;

    for (let i = 0; i < count; i++) {
      let cx: number;
      let cz: number;
      if (count === 1) {
        if (isBearDouble) {
          // Place neatly on right-front lower deck ledge so bow, gold plaque & tree stay unobstructed
          cx = 0.78;
          cz = 0.94;
        } else if (isGinger) {
          cx = 0.74;
          cz = 0.76;
        } else {
          // Gustavus / Daisy: right-front shoulder leaving crown stencil & daisies open
          cx = 0.0;
          cz = 0.88;
        }
      } else {
        const angle = (i / count) * Math.PI * 2 + Math.PI * 0.5 + Math.PI / count;
        cx = Math.cos(angle) * ringRadius;
        cz = Math.sin(angle) * ringRadius;
      }
      const cy = surfaceHeightAt(currentDesign, Math.hypot(cx, cz)) - 0.025;

      const candleHeight = count === 1 ? baseHeight + 0.14 : baseHeight + Math.sin(i * 2.13) * 0.05;
      const candleGroup = new THREE.Group();
      candleGroup.position.set(cx, cy, cz);
      candleGroup.rotation.set(Math.sin(i * 1.7) * 0.024, 0, Math.cos(i * 2.3) * 0.024);

      const pin = new THREE.Mesh(holderPinGeo, brassMat);
      pin.position.y = -0.025;
      candleGroup.add(pin);

      const bobeche = new THREE.Mesh(bobecheGeo, brassMat);
      bobeche.castShadow = true;
      bobeche.receiveShadow = true;
      candleGroup.add(bobeche);

      const waxGeo = new THREE.CylinderGeometry(0.046, 0.054, candleHeight, 22, 8);
      const wp = waxGeo.attributes.position;
      for (let v = 0; v < wp.count; v++) {
        const y = wp.getY(v);
        if (y > candleHeight * 0.4) {
          const a = Math.atan2(wp.getZ(v), wp.getX(v));
          wp.setY(v, y + Math.sin(a * 3 + i) * 0.011);
        }
      }
      waxGeo.computeVertexNormals();
      candleDisposables.push(waxGeo);

      const waxMaterial = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? 0xf6eedc : 0xeed9b7,
        roughness: 0.48,
        emissive: new THREE.Color(0xff9c38),
        emissiveMap: textures.waxSubsurface,
        emissiveIntensity: 0.0,
      });
      candleDisposables.push(waxMaterial);

      const waxMesh = new THREE.Mesh(waxGeo, waxMaterial);
      waxMesh.position.y = 0.04 + candleHeight * 0.5;
      waxMesh.castShadow = true;
      waxMesh.receiveShadow = true;
      candleGroup.add(waxMesh);

      const waxPoolControl = createLiquidWaxPoolMaterial({
        color: 0xd4b68c,
        roughness: 0.16,
        clearcoat: 0.88,
        clearcoatRoughness: 0.14,
      });
      candleDisposables.push(waxPoolControl.material);
      const waxPoolMesh = new THREE.Mesh(poolGeo, waxPoolControl.material);
      waxPoolMesh.position.y = 0.04 + candleHeight + 0.002;
      candleGroup.add(waxPoolMesh);

      const wickMesh = new THREE.Mesh(wickGeo, wickCharMat);
      wickMesh.position.set(0.004, 0.04 + candleHeight + 0.04, 0);
      wickMesh.rotation.z = -0.14;
      candleGroup.add(wickMesh);

      const emberMaterial = new THREE.MeshStandardMaterial({
        color: 0x261a14,
        emissive: new THREE.Color(0xff5e18),
        emissiveIntensity: 0,
        roughness: 0.9,
      });
      candleDisposables.push(emberMaterial);
      const emberMesh = new THREE.Mesh(emberGeo, emberMaterial);
      emberMesh.position.set(0.011, 0.04 + candleHeight + 0.084, 0);
      candleGroup.add(emberMesh);

      const haloMat = new THREE.SpriteMaterial({
        map: textures.glowSprite,
        color: 0xffb34e,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      candleDisposables.push(haloMat);
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.position.set(0.011, 0.04 + candleHeight + 0.19, 0);
      haloSprite.scale.set(0.54, 0.66, 1);
      candleGroup.add(haloSprite);

      const hoverMat = new THREE.MeshBasicMaterial({
        color: 0xffd166,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      candleDisposables.push(hoverMat);
      const hoverRing = new THREE.Mesh(hoverRingGeo, hoverMat);
      hoverRing.position.set(0, 0.04 + candleHeight + 0.03, 0);
      candleGroup.add(hoverRing);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(0, 0.04 + candleHeight + 0.06, 0);
      hitMesh.userData.candleIndex = i;
      candleGroup.add(hitMesh);

      candleRingGroup.add(candleGroup);
      candleRingGroup.updateMatrixWorld(true);

      const tipWorldPos = new THREE.Vector3();
      emberMesh.getWorldPosition(tipWorldPos);

      candles.push({
        index: i,
        group: candleGroup,
        hitMesh,
        tipWorldPos,
        waxMaterial,
        emberMaterial,
        emberMesh,
        haloSprite,
        hoverRing,
        waxPoolMesh,
        waxPoolControl,
        phase: i * 11.73 + 2.1,
        flameHeight: 0.34 + (i % 3) * 0.025,
        flameWidth: 0.145,
        state: 'unlit',
        power: 0,
        emberGlow: 0,
        leanX: 0,
        leanZ: 0,
        gustX: 0,
        gustZ: 0,
        flickerSeed: i * 4.37,
      });
    }

    return candles;
  }

  return {
    root,
    candleRingGroup,
    get candles() {
      return candles;
    },
    setDesign(design: CakeDesignId) {
      applyDesign(design);
    },
    rebuildCandles,
    getSantaHitMesh() {
      return activeSantaHitMesh;
    },
    setSantaDancing(dancing: boolean) {
      santaDancing = dancing;
    },
    updateCandleVisuals(time, dt, camera, windX, windZ, hoveredIndex, matchLit) {
      // Gently wave the small Swedish national flag on Gustavus cake!
      if (activeFlagCloth) {
        const pos = activeFlagCloth.geo.attributes.position as THREE.BufferAttribute;
        const base = activeFlagCloth.basePos;
        const windAmp = 0.025 + Math.min(0.08, Math.abs(windX) * 0.09);
        for (let i = 0; i < pos.count; i++) {
          const bx = base[i * 3];
          const by = base[i * 3 + 1];
          const dist = bx / 0.56;
          const wave = Math.sin(bx * 10.5 - time * 4.6 + by * 2.1) * windAmp * dist * dist;
          pos.setZ(i, wave);
        }
        pos.needsUpdate = true;
        activeFlagCloth.geo.computeVertexNormals();
      }

      // Merry Christmas reindeer galloping smoothly around the top layer of the cake!
      if (activeReindeer.length > 0) {
        const orbitSpeed = 0.78;
        const gallopSpeed = 8.4;
        for (const r of activeReindeer) {
          const ang = r.baseAngle + time * orbitSpeed;
          const x = Math.cos(ang) * r.radius;
          const z = Math.sin(ang) * r.radius;
          const hop = Math.abs(Math.sin(time * gallopSpeed * 0.5 + r.phase)) * 0.095;
          r.pivot.position.set(x, r.baseY + hop, z);
          // Orient along counter-clockwise tangent direction (+Z forward)
          r.pivot.rotation.y = -ang;
          // Lively prancing body pitch
          r.body.rotation.x = Math.sin(time * gallopSpeed + r.phase) * 0.14;
          // Front legs swing opposite back legs for cheerful bounding stride
          const stride = Math.sin(time * gallopSpeed + r.phase);
          r.legs[0].rotation.x = -0.58 * stride;
          r.legs[1].rotation.x = -0.45 * stride;
          r.legs[2].rotation.x = 0.58 * stride;
          r.legs[3].rotation.x = 0.45 * stride;

          // Flutter each reindeer's miniature Swedish flag smoothly behind it
          const mp = r.miniFlagGeo.attributes.position as THREE.BufferAttribute;
          const mb = r.miniFlagBase;
          for (let v = 0; v < mp.count; v++) {
            const bz = mb[v * 3 + 2];
            const dist = Math.abs(bz) / 0.22;
            const flutter = Math.sin(Math.abs(bz) * 26.0 - time * 12.5 + r.phase) * 0.022 * dist * dist;
            mp.setX(v, flutter);
          }
          mp.needsUpdate = true;
          r.miniFlagGeo.computeVertexNormals();
        }
      }

      // Santa Claus cheerfully waves, and busts a lively dance when clicked!
      if (activeSantaWaveArm) {
        if (santaDancing) {
          activeSantaWaveArm.rotation.z = 2.45 + Math.sin(time * 13.5) * 0.48;
        } else {
          activeSantaWaveArm.rotation.z = 2.25 + Math.sin(time * 4.8) * 0.24;
        }
      }
      if (activeSantaGroup) {
        if (santaDancing) {
          const bounce = Math.abs(Math.sin(time * 6.8)) * 0.068;
          activeSantaGroup.position.y = activeSantaBaseY + bounce;
          activeSantaGroup.rotation.z = Math.sin(time * 6.8) * 0.14;
          activeSantaGroup.rotation.y = Math.sin(time * 3.4) * 0.28;
        } else {
          activeSantaGroup.position.y = THREE.MathUtils.lerp(activeSantaGroup.position.y, activeSantaBaseY, 0.14);
          activeSantaGroup.rotation.z = THREE.MathUtils.lerp(activeSantaGroup.rotation.z, 0, 0.14);
          activeSantaGroup.rotation.y = THREE.MathUtils.lerp(activeSantaGroup.rotation.y, 0, 0.14);
        }
      }

      // Holiday snowplow drives smoothly around the 4th cake board perimeter
      if (activeSnowplow) {
        const sp = activeSnowplow;
        const driveSpeed = 0.42; // radians/sec around board (linear speed ~0.70 u/s)
        const ang = sp.startAngle + time * driveSpeed;
        sp.pivot.position.set(
          Math.cos(ang) * sp.orbitRadius,
          sp.baseY,
          Math.sin(ang) * sp.orbitRadius
        );
        // Orient local +Z forward along counter-clockwise tangent
        sp.pivot.rotation.y = -ang;
        // Subtle diesel rumble vibration on chassis
        sp.body.position.y = Math.sin(time * 24) * 0.0022;
        // Roll wheels forward matching linear speed (v / wheelRadius)
        const wheelSpin = (driveSpeed * sp.orbitRadius) / 0.062;
        for (const w of sp.wheels) {
          w.rotation.x += dt * wheelSpin;
        }
        // Rotating & pulsing amber roof beacon
        sp.beaconSpinner.rotation.y = time * 8.5;
        sp.beaconMat.emissiveIntensity = 0.55 + 1.95 * Math.pow(Math.max(0, Math.sin(time * 5.2)), 2);
        // Animate delicate snow spray puffs rolling off outer plow blade edge
        for (const pf of sp.snowPuffs) {
          const cycle = ((time * 2.2 + pf.phase) % (Math.PI * 2)) / (Math.PI * 2);
          pf.mesh.position.set(
            pf.baseX + cycle * 0.048,
            pf.baseY + Math.sin(cycle * Math.PI) * 0.032,
            pf.baseZ - cycle * 0.035
          );
          const s = 0.45 + Math.sin(cycle * Math.PI) * 0.85;
          pf.mesh.scale.setScalar(s);
        }
      }

      for (const c of candles) {
        c.group.updateMatrixWorld(true);
        c.emberMesh.getWorldPosition(c.tipWorldPos);

        const flicker =
          0.92 +
          0.08 * Math.sin(time * 9.4 + c.flickerSeed) +
          0.05 * Math.sin(time * 17.3 + c.flickerSeed * 2.1);

        c.waxMaterial.emissiveIntensity = c.power * 0.68 * flicker;
        c.emberMaterial.emissiveIntensity = Math.max(c.power * 1.45, c.emberGlow * 2.8);

        const haloMat = c.haloSprite.material as THREE.SpriteMaterial;
        haloMat.opacity = c.power * 0.5 * flicker;
        const hScale = 0.48 + c.power * 0.24 * flicker;
        c.haloSprite.scale.set(hScale, hScale * 1.24, 1);

        const tilt = 0.07 * Math.sin(5.7 * time + 1.8 * Math.cos(time * 2.9 + c.flickerSeed));
        const roll = 0.07 * Math.sin(4.2 * time + 0.5 * Math.cos(time * 7.9 + c.flickerSeed));
        c.waxPoolControl.waxFlow.set(windX + c.leanX, windZ + c.leanZ, tilt, roll);
        c.waxPoolControl.waxLight.set(1.0, 0.72, 0.34, c.power * 0.92 * flicker);
        c.waxPoolControl.updateViewer(c.waxPoolMesh, camera);

        const ringMat = c.hoverRing.material as THREE.MeshBasicMaterial;
        const showRing =
          hoveredIndex === c.index && ((matchLit && c.state !== 'lit') || (!matchLit && c.power > 0.25));
        ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, showRing ? 0.62 : 0, 10, dt);
        ringMat.color.setHex(matchLit ? 0xffd166 : 0xb8d8ff);
      }
    },
    dispose() {
      clearDesign();
      clearCandles();
      for (const d of disposables) d.dispose();
    },
  };
}
