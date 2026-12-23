import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
}

interface SmokeParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  phase: number;
}

export interface ParticleSystems {
  root: THREE.Group;
  emitSparks: (origin: THREE.Vector3, count: number, boost?: number) => void;
  emitSmoke: (origin: THREE.Vector3, count: number, gustX: number, gustZ: number) => void;
  update: (time: number, dt: number, windX: number, windZ: number) => void;
  dispose: () => void;
}

/**
 * Zero-GC pre-allocated particle systems for:
 * - Outdoor falling Christmas snow
 * - Subtle indoor golden dust motes near candlelight
 * - Ignition sparks / rising embers
 * - Curling post-extinguish smoke wisps
 */
export function createParticleSystems(textures: ProceduralTextureSet): ParticleSystems {
  const root = new THREE.Group();
  root.name = 'NordicParticles';
  const disposables: { dispose: () => void }[] = [];

  // --- 1. Falling Snow outside the window ---
  const snowCount = 220;
  const snowPos = new Float32Array(snowCount * 3);
  const snowSpeed = new Float32Array(snowCount);
  const snowPhase = new Float32Array(snowCount);

  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * 14.5;
    snowPos[i * 3 + 1] = Math.random() * 7.8;
    snowPos[i * 3 + 2] = -4.2 - Math.random() * 6.5;
    snowSpeed[i] = 0.52 + Math.random() * 0.68;
    snowPhase[i] = Math.random() * Math.PI * 2;
  }

  const snowGeo = new THREE.BufferGeometry();
  const snowPosAttr = new THREE.BufferAttribute(snowPos, 3);
  snowPosAttr.setUsage(THREE.DynamicDrawUsage);
  snowGeo.setAttribute('position', snowPosAttr);

  const snowMat = new THREE.PointsMaterial({
    map: textures.snowSprite,
    color: 0xeaf2ff,
    size: 0.14,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  root.add(snowPoints);
  disposables.push(snowGeo, snowMat);

  // --- 2. Subtle indoor golden dust motes ---
  const moteCount = 48;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 6.2;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 3.8;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
    motePhase[i] = Math.random() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  const motePosAttr = new THREE.BufferAttribute(motePos, 3);
  motePosAttr.setUsage(THREE.DynamicDrawUsage);
  moteGeo.setAttribute('position', motePosAttr);
  const moteMat = new THREE.PointsMaterial({
    map: textures.glowSprite,
    color: 0xffd280,
    size: 0.055,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  root.add(motePoints);
  disposables.push(moteGeo, moteMat);

  // --- 3. Ignition Sparks & Embers ---
  const maxSparks = 96;
  const sparks: SparkParticle[] = Array.from({ length: maxSparks }, () => ({
    active: false,
    x: 0,
    y: -10,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 1,
    size: 0.05,
  }));
  const sparkPos = new Float32Array(maxSparks * 3);
  const sparkCol = new Float32Array(maxSparks * 3);
  sparkPos.fill(-10);

  const sparkGeo = new THREE.BufferGeometry();
  const sparkPosAttr = new THREE.BufferAttribute(sparkPos, 3);
  const sparkColAttr = new THREE.BufferAttribute(sparkCol, 3);
  sparkPosAttr.setUsage(THREE.DynamicDrawUsage);
  sparkColAttr.setUsage(THREE.DynamicDrawUsage);
  sparkGeo.setAttribute('position', sparkPosAttr);
  sparkGeo.setAttribute('color', sparkColAttr);

  const sparkMat = new THREE.PointsMaterial({
    map: textures.glowSprite,
    size: 0.11,
    vertexColors: true,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.renderOrder = 12;
  root.add(sparkPoints);
  disposables.push(sparkGeo, sparkMat);

  // --- 4. Post-Extinguish Smoke Wisps ---
  const maxSmoke = 64;
  const smokes: SmokeParticle[] = Array.from({ length: maxSmoke }, () => ({
    active: false,
    x: 0,
    y: -10,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    age: 0,
    life: 2.2,
    size: 0.18,
    phase: 0,
  }));
  const smokeSprites: THREE.Sprite[] = [];
  for (let i = 0; i < maxSmoke; i++) {
    const smat = new THREE.SpriteMaterial({
      map: textures.smokeSprite,
      color: 0xcbd5e8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(smat);
    sp.position.set(0, -10, 0);
    sp.visible = false;
    sp.renderOrder = 11;
    root.add(sp);
    smokeSprites.push(sp);
    disposables.push(smat);
  }

  let sparkCursor = 0;
  let smokeCursor = 0;

  return {
    root,
    emitSparks(origin, count, boost = 1) {
      for (let i = 0; i < count; i++) {
        const s = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % maxSparks;
        s.active = true;
        s.x = origin.x + (Math.random() - 0.5) * 0.04;
        s.y = origin.y + (Math.random() - 0.5) * 0.03;
        s.z = origin.z + (Math.random() - 0.5) * 0.04;
        const a = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.72) * boost;
        s.vx = Math.cos(a) * spd;
        s.vy = (0.6 + Math.random() * 1.15) * boost;
        s.vz = Math.sin(a) * spd;
        s.age = 0;
        s.life = 0.35 + Math.random() * 0.55;
        s.size = 0.04 + Math.random() * 0.05;
      }
    },
    emitSmoke(origin, count, gustX, gustZ) {
      for (let i = 0; i < count; i++) {
        const sm = smokes[smokeCursor];
        const sp = smokeSprites[smokeCursor];
        smokeCursor = (smokeCursor + 1) % maxSmoke;
        sm.active = true;
        sm.x = origin.x + (Math.random() - 0.5) * 0.02;
        sm.y = origin.y + 0.03 + i * 0.03;
        sm.z = origin.z + (Math.random() - 0.5) * 0.02;
        sm.vx = gustX * 0.45 + (Math.random() - 0.5) * 0.14;
        sm.vy = 0.42 + Math.random() * 0.24;
        sm.vz = gustZ * 0.45 + (Math.random() - 0.5) * 0.14;
        sm.age = -i * 0.055;
        sm.life = 2.0 + Math.random() * 1.1;
        sm.size = 0.14 + Math.random() * 0.08;
        sm.phase = Math.random() * Math.PI * 2;
        sp.visible = true;
      }
    },
    update(time, dt, windX, windZ) {
      // Snow
      for (let i = 0; i < snowCount; i++) {
        const ix = i * 3;
        snowPos[ix] += Math.sin(time * 0.7 + snowPhase[i]) * 0.22 * dt + 0.09 * dt;
        snowPos[ix + 1] -= snowSpeed[i] * dt;
        if (snowPos[ix + 1] < -0.2) {
          snowPos[ix + 1] = 7.6;
          snowPos[ix] = (Math.random() - 0.5) * 14.5;
        }
        if (snowPos[ix] > 7.4) snowPos[ix] = -7.4;
      }
      snowPosAttr.needsUpdate = true;

      // Golden indoor dust motes
      for (let i = 0; i < moteCount; i++) {
        const ix = i * 3;
        motePos[ix] += Math.sin(time * 0.42 + motePhase[i]) * 0.08 * dt;
        motePos[ix + 1] += (0.04 + 0.03 * Math.cos(time * 0.6 + motePhase[i])) * dt;
        if (motePos[ix + 1] > 4.4) motePos[ix + 1] = 0.5;
      }
      motePosAttr.needsUpdate = true;

      // Sparks
      let anySpark = false;
      for (let i = 0; i < maxSparks; i++) {
        const s = sparks[i];
        const ix = i * 3;
        if (!s.active) continue;
        anySpark = true;
        s.age += dt;
        if (s.age >= s.life) {
          s.active = false;
          sparkPos[ix + 1] = -10;
          sparkCol[ix] = 0;
          sparkCol[ix + 1] = 0;
          sparkCol[ix + 2] = 0;
          continue;
        }
        const f = s.age / s.life;
        s.vy -= 1.85 * dt;
        s.vx = (s.vx + windX * 0.35 * dt) * (1 - 1.5 * dt);
        s.vz = (s.vz + windZ * 0.35 * dt) * (1 - 1.5 * dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        sparkPos[ix] = s.x;
        sparkPos[ix + 1] = s.y;
        sparkPos[ix + 2] = s.z;
        const fade = 1 - f;
        sparkCol[ix] = fade * 1.15;
        sparkCol[ix + 1] = fade * (0.85 - f * 0.55);
        sparkCol[ix + 2] = fade * Math.max(0, 0.35 - f * 0.7);
      }
      if (anySpark) {
        sparkPosAttr.needsUpdate = true;
        sparkColAttr.needsUpdate = true;
      }

      // Smoke wisps
      for (let i = 0; i < maxSmoke; i++) {
        const sm = smokes[i];
        const sp = smokeSprites[i];
        if (!sm.active) continue;
        sm.age += dt;
        if (sm.age < 0) {
          (sp.material as THREE.SpriteMaterial).opacity = 0;
          continue;
        }
        if (sm.age >= sm.life) {
          sm.active = false;
          sp.visible = false;
          (sp.material as THREE.SpriteMaterial).opacity = 0;
          continue;
        }
        const f = sm.age / sm.life;
        const curlX = Math.sin(sm.age * 3.1 + sm.phase) * 0.22;
        const curlZ = Math.cos(sm.age * 2.6 + sm.phase * 1.3) * 0.16;
        sm.vx = THREE.MathUtils.damp(sm.vx, curlX + windX * 0.28, 2.0, dt);
        sm.vz = THREE.MathUtils.damp(sm.vz, curlZ + windZ * 0.28, 2.0, dt);
        sm.x += sm.vx * dt;
        sm.y += sm.vy * dt * (1 - f * 0.32);
        sm.z += sm.vz * dt;
        sp.position.set(sm.x, sm.y, sm.z);
        const sc = sm.size * (0.9 + f * 3.4);
        sp.scale.set(sc, sc * 1.12, 1);
        const alpha = Math.sin(Math.min(1, f * 3.5) * (Math.PI / 2)) * (1 - f) * 0.56;
        (sp.material as THREE.SpriteMaterial).opacity = Math.max(0, alpha);
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
