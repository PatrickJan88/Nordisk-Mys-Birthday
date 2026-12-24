import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface SantaFamilyParade {
  root: THREE.Group;
  show: () => void;
  hide: () => void;
  cheer: (beat: 1 | 2 | 3) => void;
  update: (time: number, dt: number) => void;
  isVisible: () => boolean;
  dispose: () => void;
}

interface Performer {
  pivot: THREE.Group;
  body: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  head?: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRotY: number;
  hiddenY: number;
  phase: number;
  popDelay: number;
  jumpVel: number;
  jumpY: number;
  cheerEnergy: number;
  cheerSpin: number;
}

function createSnowflakeShape(outerR = 0.22, innerR = 0.08): THREE.Shape {
  const shape = new THREE.Shape();
  const points = 6;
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

function createGingerbreadShape(): THREE.Shape {
  const s = new THREE.Shape();
  // Cute chubby gingerbread man torso/arms/legs (clean curved collar so head sits proudly above)
  s.moveTo(0, 0.0);
  s.lineTo(-0.04, 0.0);
  s.lineTo(-0.09, -0.18);
  s.quadraticCurveTo(-0.14, -0.22, -0.19, -0.18);
  s.lineTo(-0.14, 0.06);
  s.lineTo(-0.16, 0.22);
  s.lineTo(-0.31, 0.29);
  s.quadraticCurveTo(-0.36, 0.35, -0.3, 0.41);
  s.lineTo(-0.13, 0.35);
  s.quadraticCurveTo(0, 0.32, 0.13, 0.35);
  s.lineTo(0.3, 0.41);
  s.quadraticCurveTo(0.36, 0.35, 0.31, 0.29);
  s.lineTo(0.16, 0.22);
  s.lineTo(0.14, 0.06);
  s.lineTo(0.19, -0.18);
  s.quadraticCurveTo(0.14, -0.22, 0.09, -0.18);
  s.lineTo(0.04, 0.0);
  s.closePath();
  return s;
}

/**
 * Builds the joyful Santa Family Finale chorus that rises from behind the cake
 * after the Swedish Birthday Song finishes on the 1st and 2nd cakes:
 * - Santa Claus (hero center)
 * - 2 Reindeers (Rudolph & Dasher)
 * - Snowman
 * - Gingerbread Cookie Man
 * - 2 Snowflake Men
 * - 2 Ginger Kings Guards
 */
export function createSantaFamilyParade(textures: ProceduralTextureSet): SantaFamilyParade {
  const root = new THREE.Group();
  root.name = 'SantaFamilyParade';
  root.visible = false;

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Shared festive PBR materials
  const redCoatMat = track(new THREE.MeshStandardMaterial({ color: 0xb51d24, roughness: 0.72 }));
  const deepRedMat = track(new THREE.MeshStandardMaterial({ color: 0x8a151b, roughness: 0.68 }));
  const whiteFurMat = track(new THREE.MeshStandardMaterial({ color: 0xf7f2ea, roughness: 0.92 }));
  const snowMat = track(new THREE.MeshStandardMaterial({ color: 0xedf4fc, roughness: 0.88 }));
  const cloudMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf2f6fc,
      emissive: new THREE.Color(0xffe7c2),
      emissiveIntensity: 0.14,
      roughness: 0.95,
    })
  );
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xf3cbb0, roughness: 0.62 }));
  const blushMat = track(new THREE.MeshStandardMaterial({ color: 0xe3847f, roughness: 0.78 }));
  const coalMat = track(new THREE.MeshStandardMaterial({ color: 0x16161a, roughness: 0.52 }));
  const goldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe0b653, metalness: 0.88, roughness: 0.24 })
  );
  const bootMat = track(new THREE.MeshStandardMaterial({ color: 0x201815, roughness: 0.55 }));
  const deerFurMat = track(new THREE.MeshStandardMaterial({ color: 0x8c5634, roughness: 0.86 }));
  const deerBellyMat = track(new THREE.MeshStandardMaterial({ color: 0xcfa57e, roughness: 0.88 }));
  const antlerMat = track(new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.82 }));
  const noseRedMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd91d22,
      emissive: new THREE.Color(0xff3824),
      emissiveIntensity: 0.65,
      roughness: 0.18,
      clearcoat: 1.0,
    })
  );
  const greenScarfMat = track(new THREE.MeshStandardMaterial({ color: 0x1d5c38, roughness: 0.86 }));
  const carrotMat = track(new THREE.MeshStandardMaterial({ color: 0xe46a1f, roughness: 0.68 }));
  const twigMat = track(new THREE.MeshStandardMaterial({ color: 0x4b2f1d, roughness: 0.9 }));
  const gingerMat = track(new THREE.MeshStandardMaterial({ color: 0xb97236, roughness: 0.74 }));
  const icingMat = track(new THREE.MeshStandardMaterial({ color: 0xfbf7f0, roughness: 0.56 }));
  const gumdropPinkMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0xe84862, roughness: 0.28, clearcoat: 0.7 })
  );
  const gumdropMintMat = track(
    new THREE.MeshPhysicalMaterial({ color: 0x3db88b, roughness: 0.28, clearcoat: 0.7 })
  );
  const iceBlueMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x8fd0ff,
      emissive: new THREE.Color(0x3a88cc),
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.1,
      clearcoat: 0.95,
    })
  );
  const icePaleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdcf1ff,
      emissive: new THREE.Color(0x7cc8ff),
      emissiveIntensity: 0.22,
      roughness: 0.25,
      clearcoat: 0.9,
    })
  );
  const glowHaloMat = track(
    new THREE.SpriteMaterial({
      map: textures.glowSprite,
      color: 0xffd27a,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  // Cute fluffy cloud cushion beneath elevated characters so they look magically buoyant
  const makeCloudPuff = (): THREE.Group => {
    const cg = new THREE.Group();
    const puffs: [number, number, number, number][] = [
      [0, -0.02, 0, 0.22],
      [-0.17, -0.05, 0.02, 0.16],
      [0.17, -0.05, -0.02, 0.16],
      [0.0, -0.06, 0.12, 0.14],
      [0.0, -0.06, -0.12, 0.14],
    ];
    for (const [px, py, pz, r] of puffs) {
      const puff = new THREE.Mesh(track(new THREE.SphereGeometry(r, 10, 8)), cloudMat);
      puff.position.set(px, py, pz);
      puff.scale.set(1.15, 0.56, 1.0);
      cg.add(puff);
    }
    return cg;
  };

  // Helper for two-eye + rosy-cheek cute face
  const addCuteEyes = (parent: THREE.Object3D, z: number, y: number, spread = 0.08, r = 0.026) => {
    const eyeGeo = track(new THREE.SphereGeometry(r, 8, 8));
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, coalMat);
      eye.position.set(sx * spread, y, z);
      parent.add(eye);
      const cheek = new THREE.Mesh(track(new THREE.SphereGeometry(r * 1.15, 8, 8)), blushMat);
      cheek.position.set(sx * (spread + 0.055), y - 0.04, z - 0.015);
      cheek.scale.set(1.2, 0.72, 0.5);
      parent.add(cheek);
    }
  };

  // 1. SANTA CLAUS (Hero Center)
  const buildSanta = (): { body: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; head: THREE.Group } => {
    const body = new THREE.Group();
    // Boots
    for (const sx of [-1, 1]) {
      const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.1, 0.2)), bootMat);
      boot.position.set(sx * 0.12, 0.05, 0.02);
      body.add(boot);
    }
    // Jolly round red coat body
    const belly = new THREE.Mesh(track(new THREE.SphereGeometry(0.32, 16, 14)), redCoatMat);
    belly.position.set(0, 0.38, 0);
    belly.scale.set(1.06, 1.12, 0.94);
    body.add(belly);
    // White fur coat trim hem & center stripe
    const hem = new THREE.Mesh(track(new THREE.TorusGeometry(0.3, 0.055, 10, 20)), whiteFurMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.set(0, 0.18, 0);
    body.add(hem);
    const frontFur = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.42, 0.08)), whiteFurMat);
    frontFur.position.set(0, 0.4, 0.27);
    body.add(frontFur);
    // Black leather belt & bright gold buckle
    const belt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.315, 0.32, 0.08, 18)), bootMat);
    belt.position.set(0, 0.36, 0);
    body.add(belt);
    const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.13, 0.11, 0.06)), goldMat);
    buckle.position.set(0, 0.36, 0.3);
    body.add(buckle);

    // Waving Arms
    const makeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.3, 0.54, 0);
      const sleeve = new THREE.Mesh(track(new THREE.CylinderGeometry(0.075, 0.09, 0.32, 10)), redCoatMat);
      sleeve.position.set(side * 0.08, 0.14, 0.02);
      sleeve.rotation.z = -side * 0.42;
      arm.add(sleeve);
      const cuff = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 10, 8)), whiteFurMat);
      cuff.position.set(side * 0.15, 0.26, 0.03);
      arm.add(cuff);
      const mitten = new THREE.Mesh(track(new THREE.SphereGeometry(0.072, 10, 8)), bootMat);
      mitten.position.set(side * 0.18, 0.33, 0.03);
      arm.add(mitten);
      body.add(arm);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Head + fluffy beard + iconic red hat
    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.02);
    const face = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 16, 14)), skinMat);
    head.add(face);
    addCuteEyes(head, 0.195, 0.04, 0.08, 0.025);
    const nose = new THREE.Mesh(track(new THREE.SphereGeometry(0.042, 10, 8)), blushMat);
    nose.position.set(0, -0.01, 0.22);
    head.add(nose);
    // Big fluffy white beard & mustache
    const beard = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 14, 12)), whiteFurMat);
    beard.position.set(0, -0.14, 0.09);
    beard.scale.set(1.06, 0.96, 0.85);
    head.add(beard);
    for (const sx of [-1, 1]) {
      const stache = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 10, 8)), whiteFurMat);
      stache.position.set(sx * 0.075, -0.055, 0.19);
      stache.scale.set(1.4, 0.72, 0.7);
      stache.rotation.z = -sx * 0.25;
      head.add(stache);
    }
    // Red conical Santa hat + fur brim + pom-pom
    const hatBrim = new THREE.Mesh(track(new THREE.TorusGeometry(0.2, 0.055, 10, 18)), whiteFurMat);
    hatBrim.rotation.x = Math.PI / 2;
    hatBrim.position.set(0, 0.15, 0);
    head.add(hatBrim);
    const hatCone = new THREE.Mesh(track(new THREE.ConeGeometry(0.21, 0.44, 16)), redCoatMat);
    hatCone.position.set(0.04, 0.34, -0.03);
    hatCone.rotation.z = -0.22;
    head.add(hatCone);
    const pom = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 10, 10)), whiteFurMat);
    pom.position.set(0.14, 0.52, -0.05);
    head.add(pom);
    body.add(head);

    return { body, leftArm, rightArm, head };
  };

  // 2. REINDEER (Rudolph / Dasher)
  const buildReindeer = (isRudolph: boolean): { body: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; head: THREE.Group } => {
    const body = new THREE.Group();
    const torso = new THREE.Mesh(track(new THREE.SphereGeometry(0.23, 14, 12)), deerFurMat);
    torso.position.set(0, 0.3, 0);
    torso.scale.set(0.95, 1.18, 0.92);
    body.add(torso);
    const belly = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 12, 10)), deerBellyMat);
    belly.position.set(0, 0.28, 0.12);
    belly.scale.set(0.9, 1.1, 0.65);
    body.add(belly);
    for (const sx of [-1, 1]) {
      const hoof = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.05, 0.14, 8)), bootMat);
      hoof.position.set(sx * 0.1, 0.07, 0.02);
      body.add(hoof);
    }
    // Cozy festive scarf
    const scarf = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.16, 0.048, 8, 16)),
      isRudolph ? redCoatMat : greenScarfMat
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.49, 0.01);
    body.add(scarf);
    const scarfTail = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.08, 0.24, 0.04)),
      isRudolph ? redCoatMat : greenScarfMat
    );
    scarfTail.position.set(0.11, 0.38, 0.16);
    scarfTail.rotation.z = -0.25;
    body.add(scarfTail);

    // Cheering front legs
    const makeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.2, 0.44, 0.02);
      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.055, 0.28, 8)), deerFurMat);
      leg.position.set(side * 0.06, 0.12, 0.03);
      leg.rotation.z = -side * 0.48;
      arm.add(leg);
      const tip = new THREE.Mesh(track(new THREE.SphereGeometry(0.05, 8, 8)), bootMat);
      tip.position.set(side * 0.12, 0.25, 0.04);
      arm.add(tip);
      body.add(arm);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Head, snout, glowing red nose & branched antlers
    const head = new THREE.Group();
    head.position.set(0, 0.67, 0.02);
    const skull = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 14, 12)), deerFurMat);
    head.add(skull);
    const snout = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 12, 10)), deerBellyMat);
    snout.position.set(0, -0.04, 0.15);
    snout.scale.set(1.05, 0.8, 1.0);
    head.add(snout);
    const nose = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.052, 10, 10)),
      isRudolph ? noseRedMat : coalMat
    );
    nose.position.set(0, -0.015, 0.245);
    head.add(nose);
    addCuteEyes(head, 0.16, 0.045, 0.075, 0.024);
    for (const sx of [-1, 1]) {
      // Ear
      const ear = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 8, 8)), deerFurMat);
      ear.position.set(sx * 0.18, 0.09, -0.02);
      ear.scale.set(1.3, 0.55, 0.65);
      ear.rotation.z = sx * 0.4;
      head.add(ear);
      // Branched antler
      const mainAnt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.024, 0.34, 6)), antlerMat);
      mainAnt.position.set(sx * 0.14, 0.26, -0.03);
      mainAnt.rotation.z = -sx * 0.38;
      head.add(mainAnt);
      const tine1 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.016, 0.16, 6)), antlerMat);
      tine1.position.set(sx * 0.22, 0.32, -0.01);
      tine1.rotation.z = -sx * 0.95;
      head.add(tine1);
      const tine2 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.011, 0.015, 0.14, 6)), antlerMat);
      tine2.position.set(sx * 0.16, 0.36, 0.04);
      tine2.rotation.x = 0.55;
      head.add(tine2);
    }
    body.add(head);
    return { body, leftArm, rightArm, head };
  };

  // 3. SNOWMAN
  const buildSnowman = (): { body: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; head: THREE.Group } => {
    const body = new THREE.Group();
    const bottomBall = new THREE.Mesh(track(new THREE.SphereGeometry(0.26, 16, 14)), snowMat);
    bottomBall.position.set(0, 0.22, 0);
    body.add(bottomBall);
    const midBall = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 16, 14)), snowMat);
    midBall.position.set(0, 0.5, 0);
    body.add(midBall);
    // Coal buttons
    for (const by of [0.44, 0.52, 0.6]) {
      const btn = new THREE.Mesh(track(new THREE.SphereGeometry(0.025, 8, 8)), coalMat);
      btn.position.set(0, by, 0.19);
      body.add(btn);
    }
    // Red winter scarf
    const scarf = new THREE.Mesh(track(new THREE.TorusGeometry(0.16, 0.045, 8, 16)), redCoatMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.65, 0);
    body.add(scarf);
    const scarfHang = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.22, 0.038)), redCoatMat);
    scarfHang.position.set(0.1, 0.54, 0.17);
    scarfHang.rotation.z = -0.2;
    body.add(scarfHang);

    // Waving twig arms
    const makeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.18, 0.56, 0);
      const stick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.02, 0.34, 6)), twigMat);
      stick.position.set(side * 0.12, 0.14, 0);
      stick.rotation.z = -side * 0.68;
      arm.add(stick);
      const twig = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01, 0.012, 0.1, 5)), twigMat);
      twig.position.set(side * 0.2, 0.22, 0);
      twig.rotation.z = -side * 0.1;
      arm.add(twig);
      body.add(arm);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    // Head + carrot nose + top hat
    const head = new THREE.Group();
    head.position.set(0, 0.79, 0);
    const hBall = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 14, 12)), snowMat);
    head.add(hBall);
    addCuteEyes(head, 0.145, 0.03, 0.06, 0.022);
    const carrot = new THREE.Mesh(track(new THREE.ConeGeometry(0.03, 0.18, 8)), carrotMat);
    carrot.rotation.x = Math.PI / 2;
    carrot.position.set(0, -0.01, 0.21);
    head.add(carrot);
    // Jaunty black top hat with crimson ribbon band
    const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 16)), coalMat);
    brim.position.set(0, 0.13, 0);
    head.add(brim);
    const band = new THREE.Mesh(track(new THREE.CylinderGeometry(0.122, 0.122, 0.055, 16)), redCoatMat);
    band.position.set(0, 0.17, 0);
    head.add(band);
    const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.125, 0.115, 0.2, 16)), coalMat);
    crown.position.set(0, 0.28, 0);
    head.add(crown);
    body.add(head);
    return { body, leftArm, rightArm, head };
  };

  // 4. GINGERBREAD COOKIE MAN (clear proud face matching reference photo!)
  const buildGingerbreadMan = (): { body: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; head: THREE.Group } => {
    const body = new THREE.Group();
    const chocoMat = track(
      new THREE.MeshPhysicalMaterial({ color: 0x3b1b0e, roughness: 0.28, clearcoat: 0.62 })
    );
    const brightRedMat = track(
      new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.44 })
    );
    const hollyMat = track(
      new THREE.MeshStandardMaterial({ color: 0x1e6b36, roughness: 0.56 })
    );

    const gShape = createGingerbreadShape();
    const gGeo = track(
      new THREE.ExtrudeGeometry(gShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.025,
        bevelSegments: 3,
      })
    );
    gGeo.center();
    const cookie = new THREE.Mesh(gGeo, gingerMat);
    cookie.scale.setScalar(1.22);
    cookie.position.y = 0.38;
    body.add(cookie);

    // Chubby rounded baked cookie head sitting proudly ABOVE shoulders (zero body overlap!)
    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.03);
    const headPuff = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.215, 22, 16)),
      gingerMat
    );
    headPuff.scale.set(1.03, 0.96, 0.48);
    head.add(headPuff);

    // Crisp front facial features (all cleanly proud of head surface z = 0.103)
    const eyeGeo = track(new THREE.SphereGeometry(0.028, 12, 10));
    const glintGeo = track(new THREE.SphereGeometry(0.009, 8, 8));
    const browGeo = track(new THREE.TorusGeometry(0.036, 0.0095, 6, 12, Math.PI * 0.78));
    for (const sx of [-1, 1]) {
      // Glossy dark-chocolate bead eyes + tiny white sparkle glint
      const eye = new THREE.Mesh(eyeGeo, chocoMat);
      eye.position.set(sx * 0.072, 0.028, 0.098);
      eye.scale.set(1.0, 1.0, 0.78);
      head.add(eye);
      const glint = new THREE.Mesh(glintGeo, icingMat);
      glint.position.set(sx * 0.072 - 0.009, 0.04, 0.12);
      head.add(glint);

      // Cute arched dark-chocolate eyebrows
      const brow = new THREE.Mesh(browGeo, chocoMat);
      brow.position.set(sx * 0.072, 0.072, 0.096);
      brow.rotation.z = sx * 0.18 + Math.PI * 0.11;
      head.add(brow);

      // Warm rosy coral-pink cheeks
      const cheek = new THREE.Mesh(track(new THREE.SphereGeometry(0.034, 10, 8)), blushMat);
      cheek.position.set(sx * 0.118, -0.028, 0.09);
      cheek.scale.set(1.2, 0.82, 0.45);
      head.add(cheek);
    }

    // Cheerful wide red icing smile
    const smile = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.072, 0.0145, 8, 18, Math.PI)),
      brightRedMat
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.018, 0.1);
    head.add(smile);

    // Cute white icing forehead swirl curl
    const curl = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.028, 0.0085, 6, 14, Math.PI * 1.55)),
      icingMat
    );
    curl.position.set(0.01, 0.145, 0.082);
    curl.rotation.z = Math.PI * 0.7;
    head.add(curl);

    // Jaunty mini red Santa hat on upper-right side of head
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0.095, 0.165, 0.0);
    hatGroup.rotation.z = -0.52;
    const hatBrim = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.112, 0.036, 10, 18)).rotateX(Math.PI / 2),
      whiteFurMat
    );
    hatBrim.scale.set(1.06, 0.86, 1.0);
    hatGroup.add(hatBrim);
    const hatCone = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.105, 0.22, 14)),
      brightRedMat
    );
    hatCone.position.set(0.025, 0.1, 0);
    hatCone.rotation.z = -0.22;
    hatGroup.add(hatCone);
    const hatPom = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 10, 8)), whiteFurMat);
    hatPom.position.set(0.068, 0.2, 0);
    hatGroup.add(hatPom);
    head.add(hatGroup);

    body.add(head);

    // Festive red & green striped knit scarf framing the neck cleanly
    const scarfWrap = new THREE.Group();
    scarfWrap.position.set(0, 0.625, 0.025);
    const scarfBase = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.148, 0.042, 10, 22)).rotateX(Math.PI / 2),
      brightRedMat
    );
    scarfBase.scale.set(1.18, 0.82, 0.92);
    scarfWrap.add(scarfBase);
    for (let s = 0; s < 7; s++) {
      const ang = -1.15 + s * 0.38;
      if (s % 2 === 0) {
        const stripe = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.042, 0.086, 0.092)),
          greenScarfMat
        );
        stripe.position.set(Math.sin(ang) * 0.17, 0, Math.cos(ang) * 0.115);
        stripe.rotation.y = ang;
        scarfWrap.add(stripe);
      }
    }
    // Hanging striped scarf tail down right front chest
    for (let t = 0; t < 4; t++) {
      const seg = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.095, 0.056, 0.034)),
        t % 2 === 0 ? greenScarfMat : brightRedMat
      );
      seg.position.set(0.095, -0.055 - t * 0.052, 0.108);
      seg.rotation.z = 0.08;
      scarfWrap.add(seg);
    }
    body.add(scarfWrap);

    // Two glossy dark-chocolate buttons cleanly proud of the torso
    for (const by of [0.47, 0.35]) {
      const btn = new THREE.Mesh(track(new THREE.SphereGeometry(0.034, 12, 10)), chocoMat);
      btn.position.set(0, by, 0.098);
      btn.scale.set(1.0, 1.0, 0.55);
      body.add(btn);
    }

    // Crisp white icing zig-zag wrist trims on both arms
    for (const sx of [-1, 1]) {
      const wristPts = [
        new THREE.Vector3(sx * 0.28, 0.525, 0.09),
        new THREE.Vector3(sx * 0.305, 0.485, 0.09),
        new THREE.Vector3(sx * 0.278, 0.445, 0.09),
        new THREE.Vector3(sx * 0.302, 0.408, 0.09),
      ];
      const wristMesh = new THREE.Mesh(
        track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wristPts), 16, 0.012, 6, false)),
        icingMat
      );
      body.add(wristMesh);
    }

    // Cute cheering animated arm accents (festive holly sprig + twin berries on right hand!)
    const makeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.32, 0.5, 0.03);
      if (side === 1) {
        const stem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6)), twigMat);
        stem.position.set(0.01, 0.06, 0.02);
        arm.add(stem);
        for (const lx of [-1, 1]) {
          const leaf = new THREE.Mesh(track(new THREE.ConeGeometry(0.032, 0.085, 6)), hollyMat);
          leaf.position.set(0.01 + lx * 0.045, 0.125, 0.025);
          leaf.rotation.z = -lx * 1.15;
          leaf.scale.set(1.0, 1.0, 0.32);
          arm.add(leaf);
          const berry = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 8, 8)), brightRedMat);
          berry.position.set(0.01 + lx * 0.02, 0.1, 0.042);
          arm.add(berry);
        }
      } else {
        const candyCaneDot = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 8, 8)), gumdropPinkMat);
        candyCaneDot.position.set(-0.02, 0.01, 0.058);
        arm.add(candyCaneDot);
      }
      body.add(arm);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);
    return { body, leftArm, rightArm, head };
  };

  // 5. SNOWFLAKE MAN (Sparkling winter crystal sprite!)
  const buildSnowflakeMan = (): { body: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; head: THREE.Group } => {
    const body = new THREE.Group();
    const robe = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 0.56, 6)), iceBlueMat);
    robe.position.set(0, 0.3, 0);
    body.add(robe);
    const trim = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.036, 8, 12)), icePaleMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.set(0, 0.12, 0);
    body.add(trim);
    const scarf = new THREE.Mesh(track(new THREE.TorusGeometry(0.12, 0.038, 8, 12)), snowMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 0.55, 0);
    body.add(scarf);

    const makeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * 0.15, 0.5, 0);
      const stick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.032, 0.28, 6)), icePaleMat);
      stick.position.set(side * 0.09, 0.11, 0);
      stick.rotation.z = -side * 0.6;
      arm.add(stick);
      const star = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.055, 0)), goldMat);
      star.position.set(side * 0.18, 0.24, 0);
      arm.add(star);
      body.add(arm);
      return arm;
    };
    const leftArm = makeArm(-1);
    const rightArm = makeArm(1);

    const head = new THREE.Group();
    head.position.set(0, 0.72, 0);
    // Sparkling 6-pointed crystalline snowflake halo/crown behind smiling face
    const flakeGeo = track(
      new THREE.ExtrudeGeometry(createSnowflakeShape(0.28, 0.095), {
        depth: 0.04,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.012,
        bevelSegments: 2,
      })
    );
    const flake = new THREE.Mesh(flakeGeo, icePaleMat);
    flake.position.set(0, 0.02, -0.05);
    head.add(flake);
    const face = new THREE.Mesh(track(new THREE.SphereGeometry(0.145, 14, 12)), snowMat);
    head.add(face);
    addCuteEyes(head, 0.132, 0.025, 0.052, 0.022);
    body.add(head);
    return { body, leftArm, rightArm, head };
  };

  // 6. GINGER KINGS GUARD (Royal Swedish Gingerbread Guard!)
  const buildGingerGuard = (side: -1 | 1): { body: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; head: THREE.Group } => {
    const body = new THREE.Group();
    for (const sx of [-1, 1]) {
      const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.14, 0.15)), bootMat);
      boot.position.set(sx * 0.09, 0.07, 0.02);
      body.add(boot);
    }
    // Royal crimson tunic over baked gingerbread frame
    const tunic = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 12)), deepRedMat);
    tunic.position.set(0, 0.36, 0);
    body.add(tunic);
    // Crossed gold royal bandolier & buttons
    const sash = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.4, 0.06)), goldMat);
    sash.position.set(0, 0.38, 0.17);
    sash.rotation.z = 0.52;
    body.add(sash);
    for (const sx of [-1, 1]) {
      const ep = new THREE.Mesh(track(new THREE.SphereGeometry(0.065, 8, 8)), goldMat);
      ep.position.set(sx * 0.19, 0.53, 0);
      ep.scale.set(1.15, 0.65, 0.9);
      body.add(ep);
    }

    // Waving guard arm + Candy-Cane Royal Halberd Spear arm
    const makeArm = (armSide: -1 | 1, holdsSpear: boolean) => {
      const arm = new THREE.Group();
      arm.position.set(armSide * 0.2, 0.5, 0);
      const sleeve = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.055, 0.28, 8)), deepRedMat);
      sleeve.position.set(armSide * 0.05, 0.11, 0.02);
      sleeve.rotation.z = -armSide * 0.35;
      arm.add(sleeve);
      const cuff = new THREE.Mesh(track(new THREE.SphereGeometry(0.052, 8, 8)), icingMat);
      cuff.position.set(armSide * 0.09, 0.24, 0.02);
      arm.add(cuff);
      if (holdsSpear) {
        const staff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 6)), goldMat);
        staff.position.set(armSide * 0.11, 0.36, 0.04);
        arm.add(staff);
        const blade = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.075, 0)), goldMat);
        blade.position.set(armSide * 0.11, 0.84, 0.04);
        blade.scale.set(0.75, 1.45, 0.32);
        arm.add(blade);
      }
      body.add(arm);
      return arm;
    };
    const leftArm = makeArm(-1, side < 0);
    const rightArm = makeArm(1, side > 0);

    // Gingerbread face + icing mustache + tall royal guard bearskin hat!
    const head = new THREE.Group();
    head.position.set(0, 0.72, 0);
    const face = new THREE.Mesh(track(new THREE.SphereGeometry(0.165, 14, 12)), gingerMat);
    head.add(face);
    addCuteEyes(head, 0.148, 0.03, 0.06, 0.022);
    for (const sx of [-1, 1]) {
      const stache = new THREE.Mesh(track(new THREE.BoxGeometry(0.075, 0.028, 0.035)), icingMat);
      stache.position.set(sx * 0.045, -0.04, 0.155);
      stache.rotation.z = -sx * 0.22;
      head.add(stache);
    }
    // Tall fluffy royal guard hat with gold badge
    const hat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.155, 0.145, 0.34, 14)), coalMat);
    hat.position.set(0, 0.28, 0);
    head.add(hat);
    const strap = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.015, 6, 14)), goldMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.set(0, 0.125, 0.02);
    head.add(strap);
    const crest = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 8, 8)), goldMat);
    crest.position.set(0, 0.3, 0.145);
    crest.scale.set(1.0, 1.2, 0.5);
    head.add(crest);
    body.add(head);
    return { body, leftArm, rightArm, head };
  };

  // Semicircular Rainbow Chorus Layout behind the cake (every face visible!)
  interface RosterSlot {
    x: number;
    y: number;
    z: number;
    scale: number;
    withCloud: boolean;
    popDelay: number;
    build: () => { body: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; head: THREE.Group };
  }

  const roster: RosterSlot[] = [
    { x: -2.85, y: 0.02, z: -1.05, scale: 1.0, withCloud: false, popDelay: 0.32, build: () => buildGingerGuard(-1) },
    { x: -2.25, y: 0.72, z: -1.42, scale: 0.96, withCloud: true, popDelay: 0.24, build: buildSnowflakeMan },
    { x: -1.62, y: 1.32, z: -1.62, scale: 1.02, withCloud: true, popDelay: 0.16, build: buildSnowman },
    { x: -0.88, y: 1.75, z: -1.74, scale: 0.98, withCloud: true, popDelay: 0.08, build: () => buildReindeer(true) },
    { x: 0.0, y: 2.02, z: -1.8, scale: 1.08, withCloud: true, popDelay: 0.0, build: buildSanta },
    { x: 0.88, y: 1.75, z: -1.74, scale: 0.98, withCloud: true, popDelay: 0.08, build: () => buildReindeer(false) },
    { x: 1.62, y: 1.32, z: -1.62, scale: 1.04, withCloud: true, popDelay: 0.16, build: buildGingerbreadMan },
    { x: 2.25, y: 0.72, z: -1.42, scale: 0.96, withCloud: true, popDelay: 0.24, build: buildSnowflakeMan },
    { x: 2.85, y: 0.02, z: -1.05, scale: 1.0, withCloud: false, popDelay: 0.32, build: () => buildGingerGuard(1) },
  ];

  const performers: Performer[] = roster.map((slot, idx) => {
    const pivot = new THREE.Group();
    const hiddenY = -1.65;
    pivot.position.set(slot.x, hiddenY, slot.z);
    const baseRotY = -slot.x * 0.14;
    pivot.rotation.y = baseRotY;
    pivot.scale.setScalar(slot.scale);

    const { body, leftArm, rightArm, head } = slot.build();
    pivot.add(body);

    if (slot.withCloud) {
      const cloud = makeCloudPuff();
      cloud.position.y = 0.02;
      pivot.add(cloud);
    }

    // Subtle warm golden backlight halo behind Santa
    if (idx === 4) {
      const halo = new THREE.Sprite(glowHaloMat);
      halo.position.set(0, 0.56, -0.22);
      halo.scale.set(2.3, 2.3, 1);
      pivot.add(halo);
    }

    root.add(pivot);
    return {
      pivot,
      body,
      leftArm,
      rightArm,
      head,
      baseX: slot.x,
      baseY: slot.y,
      baseZ: slot.z,
      baseRotY,
      hiddenY,
      phase: idx * 0.85,
      popDelay: slot.popDelay,
      jumpVel: 0,
      jumpY: 0,
      cheerEnergy: 0,
      cheerSpin: 0,
    };
  });

  let showing = false;
  let stateElapsed = 0;

  return {
    root,
    show() {
      showing = true;
      stateElapsed = 0;
      root.visible = true;
      for (const p of performers) {
        p.jumpVel = 0;
        p.jumpY = 0;
        p.cheerEnergy = 0.35;
        p.cheerSpin = 0;
      }
    },
    hide() {
      showing = false;
      stateElapsed = 0;
    },
    cheer(beat: 1 | 2 | 3) {
      const impulse = beat === 1 ? 2.5 : beat === 2 ? 3.2 : 4.0;
      for (let i = 0; i < performers.length; i++) {
        const p = performers[i];
        p.jumpVel = impulse * (0.9 + (i % 3) * 0.08);
        p.cheerEnergy = beat === 3 ? 1.5 : 1.0 + beat * 0.15;
        if (beat === 3 && (i === 4 || i === 0 || i === 8)) {
          p.cheerSpin = (i === 0 ? -1 : 1) * Math.PI * 2;
        }
      }
    },
    isVisible() {
      return root.visible;
    },
    update(time: number, dt: number) {
      if (!root.visible) return;
      stateElapsed += dt;

      let anyVisible = false;
      for (const p of performers) {
        const active = showing && stateElapsed >= p.popDelay;
        const targetY = active ? p.baseY : p.hiddenY;
        const lambda = active ? 7.8 : 6.4;
        p.pivot.position.y = THREE.MathUtils.damp(p.pivot.position.y, targetY, lambda, dt);

        if (showing || p.pivot.position.y > p.hiddenY + 0.08) {
          anyVisible = true;
        }

        // Spring jump physics for joyful "Hurra!" hops
        if (p.jumpY > 0 || p.jumpVel > 0) {
          p.jumpVel -= 14.5 * dt;
          p.jumpY += p.jumpVel * dt;
          if (p.jumpY < 0) {
            p.jumpY = 0;
            p.jumpVel = 0;
          }
        }
        p.cheerEnergy = THREE.MathUtils.damp(p.cheerEnergy, 0, 2.2, dt);
        p.cheerSpin = THREE.MathUtils.damp(p.cheerSpin, 0, 4.5, dt);

        const sway = Math.sin(time * 3.8 + p.phase) * (0.045 + p.cheerEnergy * 0.06);
        p.body.position.y = p.jumpY + Math.abs(Math.sin(time * 3.6 + p.phase)) * 0.03;
        p.body.rotation.z = sway;
        p.pivot.rotation.y = p.baseRotY + p.cheerSpin;

        // Joyful arm waving overhead during Hurra cheers!
        const armWave = Math.sin(time * (7.2 + p.cheerEnergy * 6.0) + p.phase) * (0.25 + p.cheerEnergy * 0.42);
        if (p.leftArm) p.leftArm.rotation.z = 0.25 + p.cheerEnergy * 0.52 + armWave * 0.5;
        if (p.rightArm) p.rightArm.rotation.z = -0.25 - p.cheerEnergy * 0.52 - armWave * 0.5;
        if (p.head) p.head.rotation.z = -sway * 1.4;
      }

      if (!showing && !anyVisible) {
        root.visible = false;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
