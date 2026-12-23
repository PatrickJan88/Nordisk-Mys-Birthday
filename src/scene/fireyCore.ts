/**
 * Volumetric flame engine adapted from FireyJS (https://github.com/maxliebscher/FireyJS)
 * Copyright (c) 2026 Max Liebscher and FireyJS contributors (MIT License).
 *
 * Implements:
 * - 64^3 periodic 3-octave 4-channel turbulence Data3DTexture (`createFlowTexture`)
 * - Depth-tested InstancedBufferGeometry volumetric slice stack with wind-sheared local rays
 * - Authentic FireyJS `wick` flame-field kernel (dark fuel-rich core, blue base skirt,
 *   luminous reaction sheet, waist-narrowing flutter, matchhead catch-up flare cloud)
 * - Display-transform chord-compensated alpha output so thin slices never clip prematurely
 * - Analytical `waxRay` meniscus reflection shader for melted candle wax pools
 */
import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Generates FireyJS's periodic band-limited 3D turbulence texture.
 * Trilinear filtering in GLSL follows rising flame parcels smoothly in 3D.
 */
export function createFlowTexture(): THREE.Data3DTexture {
  const size = 64;
  const data = new Uint8Array(size * size * size * 4);
  const rand = mulberry32(0xca7e);
  const samples = new Float32Array(size * size * size);

  for (let channel = 0; channel < 4; channel++) {
    samples.fill(0);
    for (let octave = 0; octave < 3; octave++) {
      const n = 8 << octave;
      const mask = n - 1;
      const grid = new Float32Array(n * n * n);
      for (let i = 0; i < grid.length; i++) grid[i] = rand();
      const amp = octave === 0 ? 0.61 : octave === 1 ? 0.27 : 0.12;
      const frac = new Float32Array(size);
      const id = new Int32Array(size);
      for (let i = 0; i < size; i++) {
        frac[i] = smooth01(((i * n) / size) % 1);
        id[i] = Math.floor((i * n) / size);
      }

      let p = 0;
      for (let z = 0; z < size; z++) {
        const a = id[z] * n * n;
        const b = ((id[z] + 1) & mask) * n * n;
        const fz = frac[z];
        for (let y = 0; y < size; y++) {
          const c = id[y] * n;
          const d = ((id[y] + 1) & mask) * n;
          const fy = frac[y];
          for (let x = 0; x < size; x++) {
            const l = id[x];
            const r = (l + 1) & mask;
            const u = frac[x];
            const low = lerp(
              lerp(grid[a + c + l], grid[a + c + r], u),
              lerp(grid[a + d + l], grid[a + d + r], u),
              fy
            );
            const high = lerp(
              lerp(grid[b + c + l], grid[b + c + r], u),
              lerp(grid[b + d + l], grid[b + d + r], u),
              fy
            );
            samples[p++] += amp * lerp(low, high, fz);
          }
        }
      }
    }
    for (let i = 0; i < samples.length; i++) {
      data[4 * i + channel] = Math.max(0, Math.min(255, Math.round(samples[i] * 255)));
    }
  }

  const map = new THREE.Data3DTexture(data, size, size, size);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.wrapR = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.unpackAlignment = 1;
  map.name = 'FireyJS • turbulence';
  map.needsUpdate = true;
  return map;
}

export interface VolumetricFlameBank {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  setPort: (
    index: number,
    worldX: number,
    worldY: number,
    worldZ: number,
    phase: number,
    width: number,
    height: number,
    depth: number,
    power: number,
    leanX: number,
    leanZ: number
  ) => void;
  setInstanceCount: (count: number) => void;
  updateUniforms: (
    time: number,
    camera: THREE.Camera,
    windX: number,
    windZ: number,
    catchUp: number,
    intake: number
  ) => void;
  dispose: () => void;
}

export interface FlameBankOptions {
  maxPorts: number;
  sliceCount: number;
  flowTexture: THREE.Data3DTexture;
  /** FireyJS rush mode: 0.35 = sheltered candle wick, 1.15 = wooden match head */
  rush: number;
  /** Optical density multiplier along each slice ray */
  opticalDensity: number;
  /** Global intensity multiplier */
  intensity?: number;
  /** Color warmth boost (1.0 = classic FireyJS candle) */
  blueBoost?: number;
}

const FLAME_VERTEX_SHADER = /* glsl */ `
  uniform vec4 fyEye;
  uniform vec4 fyWind;

  attribute vec4 fyPort;   // xyz = base world pos, w = phase
  attribute vec4 fyExtent; // xyz = width, height, depth, w = power
  attribute vec4 fyLean;   // xy = lean shear, zw = slope

  varying vec4 vLocal;
  varying vec4 vDetail;

  void main() {
    float perspective = 1.0 - fyEye.w;
    vec3 shift = vec3(fyLean.x + fyWind.x, 0.0, fyLean.y + fyWind.y);
    vec3 middle = fyPort.xyz + (shift + vec3(0.0, 1.0, 0.0)) * fyExtent.y * 0.5;
    vec3 eye = fyEye.xyz - middle * perspective;
    vec2 slope = fyLean.zw / max(vec2(0.0001), fyExtent.xz);
    float dy = (eye.y - dot(slope, eye.xz)) / max(0.12, 1.0 - dot(shift.xz, slope));
    vec3 local = (vec3(eye.x, dy, eye.z) - shift * dy) / max(vec3(0.0001), fyExtent.xyz);

    vec3 a = abs(local);
    float major = max(a.x, max(a.y, a.z));
    vec3 q;
    if (a.x >= a.y && a.x >= a.z) {
      q = vec3(position.z * sign(local.x), position.y, position.x);
    } else if (a.y >= a.z) {
      q = vec3(position.x, position.z * sign(local.y), position.y);
    } else {
      q = vec3(position.x, position.y, position.z * sign(local.z));
    }

    vec3 p = q + vec3(0.0, 0.5, 0.0);
    vec3 world = fyPort.xyz + p * fyExtent.xyz + shift * (p.y * fyExtent.y);
    world.y += dot(p.xz, fyLean.zw);

    vec3 ray = clamp((local - q * perspective) / max(0.0001, abs(major - position.z * perspective)), -2.0, 2.0);
    vLocal = vec4(p, ray.x);
    vDetail = vec4(fyPort.w, fyExtent.w, ray.yz);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 1.0);
  }
`;

// FireyJS WebGL 2 fragment shader using GLSL3 for clean `textureLod(..., sampler3D)`
const FLAME_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  precision highp sampler3D;

  uniform sampler3D fieldMap;
  uniform vec4 fyTime;  // x = elapsed, y = intensity, z = opticalStep, w = debug(0)
  uniform vec4 fyWind;  // xy = draft, z = rush mode (candle vs match), w = blueBoost
  uniform vec4 fyX;     // x = catchUp flare, y = intake
  uniform vec4 fyZ;     // xy = mid-height swing, w = slice spacing
  uniform vec4 fyEdge;
  uniform vec4 fyBody;
  uniform vec4 fyCore;
  uniform float fyLayers;

  in vec4 vLocal;
  in vec4 vDetail;

  out vec4 fragColor;

  vec4 fieldAt(vec3 p, float lod) {
    return textureLod(fieldMap, p, lod);
  }

  vec4 evalWick(vec4 localPos, vec4 detail) {
    vec3 rayStep = vec3(localPos.w, detail.zw);
    float opticalStep = fyTime.z * min(1.73, length(rayStep));

    float h = localPos.y;
    vec2 xz = localPos.xz * 2.0;
    float phase = detail.x;
    float power = clamp(detail.y * fyTime.y, 0.0, 2.0);
    if (power < 0.004) return vec4(0.0);

    float t = fyTime.x + phase;
    float lift = clamp(h / (0.32 + 0.68 * sqrt(max(0.0001, power))), 0.0, 1.3);
    float v = lift;
    float offset = phase * 0.061;

    xz = xz - fyZ.xy * (h * (1.0 - h));
    xz = xz / (0.39 + 0.61 * sqrt(min(1.0, power)));

    float rush = fyWind.z;
    float matchHead = smoothstep(0.86, 1.28, rush);
    float shield = 1.0 - smoothstep(0.22, 0.31, rush);
    float lighter = smoothstep(0.52, 0.74, rush) * (1.0 - matchHead);
    float draft = length(fyWind.xy);

    float catchUp = fyX.x;
    float flare = catchUp * (0.158 + matchHead * 0.842);
    float intake = fyX.y;
    float wrinkle = sin(14.07 * t - 11.82 * v + phase) * (0.28 + 0.72 * matchHead);
    float slip = matchHead * (1.0 - smoothstep(0.04, 0.39, v));
    xz.x = xz.x - 0.158 * slip;
    xz = xz / (1.0 + 0.187 * flare + 0.034 * slip + 0.056 * intake);

    vec3 center = vec3(offset + v * 0.061, (v * 0.29 - t * 0.38), offset * 0.76 + t * 0.056);
    vec4 surge = fieldAt(vec3(offset * 0.51, t * 0.169, offset * 0.32), 0.0) - vec4(0.5);
    vec4 rushes = fieldAt(center + vec3(xz.x * 0.093, 0.0, xz.y * 0.093), 0.0) - vec4(0.5);
    vec4 fold = fieldAt(center * 1.95 + vec3(xz.x * 0.266, 0.0, xz.y * 0.266) + rushes.yzx * 0.13, 0.0) - vec4(0.5);

    float head = clamp(v, 0.0, 1.0);
    float pull = smoothstep(0.12, 0.42, abs(surge.z));
    float flutter = (0.192 + 0.731 * rush + 0.577 * draft) * (0.72 + 0.529 * pull + 0.279 * flare);
    float strain = (0.28 * fold.x + 0.84 * rushes.z + 0.61 * surge.w) * flutter;

    vec2 lean = (surge.xy * 1.75 + vec2(0.17 * sin(3.83 * t), 0.096 * sin(4.79 * t))) * head * head * (0.22 + 1.12 * rush);
    float pulse = sin(t * 5.31 - v * 6.66 + 1.4 * surge.w);
    lean = lean + rushes.yx * flutter * head * 1.672 + fold.xy * 0.381 * head * matchHead;
    lean = lean + vec2(0.39 * strain, 0.119 * strain) * head * head;
    lean.x = lean.x + (0.139 * intake + 0.043 * wrinkle - 0.167 * slip) * head * head;
    lean.x = lean.x + (0.057 + 0.214 * rush) * pulse * head * head + 0.036 * rush * sin(t * 11.31 - v * 15.46) * head;

    vec2 stretch = vec2(1.0 - shield * 0.138, 1.0 + 0.45 * shield + 0.11 * matchHead);
    float r = length((xz - lean) * stretch);
    float y = v * (1.098 + 0.016 * sin(10.43 * t) + 0.119 * surge.w + strain * 0.466 + 0.102 * pull * matchHead - 0.061 * intake - 0.139 * flare);
    float cap = clamp(1.0 - y, 0.0, 1.0);
    float radius = sqrt(max(0.0, 1.0 - pow(1.0 - clamp(y / 0.336, 0.0, 1.0), 2.0)));
    float foot = radius * (0.84 + 0.027 * matchHead + 0.096 * shield - 0.131 * lighter);
    float curl = (0.52 * fold.z + 1.17 * rushes.w) * flutter * (0.038 + 0.25 * y);
    float undulation = 0.115 * sin(y * 7.39 - 0.497) + 0.031 * sin(t * 7.639 - y * 8.14);
    float width = foot * pow(cap, 1.43 + 0.164 * shield) + undulation * cap + curl;
    width = width * (1.0 + 0.68 * strain * smoothstep(0.04, 0.37, y));
    width = width + matchHead * (0.047 * wrinkle + 0.195 * fold.y + 0.122 * rushes.z + 0.043 * slip) * smoothstep(0.0, 0.139, y) * cap;
    width = width + 0.057 * shield * (1.0 - smoothstep(0.24, 0.51, y));
    width = width * (1.0 + (0.033 + 0.223 * matchHead) * sin(t * 12.98 - y * 14.19 + 1.714 * surge.w) * smoothstep(0.21, 0.89, y));

    float skin = width - r;
    float mantle = smoothstep(0.012, 0.097, y) * (1.0 - smoothstep(0.76, 1.0, y)) * (1.0 - smoothstep(0.77, 1.0, length(xz)));
    float rich = 0.164 + 0.073 * lighter - 0.047 * matchHead;
    float pocket = smoothstep(0.015, 0.24, y) * (1.0 - smoothstep(0.247, 0.534, y + 0.316 * r + 0.083 * strain));
    float soot = 0.142 * matchHead + 0.103 * shield + 0.368 * lighter;
    float dark = pocket * (1.0 - smoothstep(0.148, 0.381, r + 0.069 * fold.z));
    float root = y + 0.238 * r - 0.156 + flutter * 0.147 * fold.y + 0.064 * rushes.x;
    float footShape = root - rich + 0.171 * r + 0.149 * y * y;
    float opening = 1.0 - smoothstep(0.0, 0.267, r);
    float unburnt = opening * (0.062 + 0.069 * (1.0 - matchHead));
    float oxygen = smoothstep(-0.032, 0.084, footShape - unburnt - 0.021 + flare * 0.117);
    float hot = smoothstep(0.0, 0.176, skin) * smoothstep(0.068, 0.34, root + 0.24 * r);
    float boundary = skin - 0.051 - 0.079 * rushes.y - 0.037 * strain;
    float shell = 1.0 - smoothstep(0.003, 0.084, abs(boundary));
    float film = smoothstep(-0.021, 0.096, skin);
    float bright = pow(clamp(1.0 - abs(skin - 0.116) * 4.84, 0.0, 1.0), 2.0);
    float core = 0.009 + 0.113 * oxygen + 0.186 * bright;
    float crown = 0.887 + 0.186 * surge.x + 0.11 * pull * matchHead;
    float blueJet = 1.0 - smoothstep(0.018, 0.157, abs(skin - 0.077));
    float gap = 1.0 - smoothstep(0.151, 0.418 + soot * 0.187, y + 0.318 * r + flare * 0.051);
    float gas = 1.0 - smoothstep(-0.035, 0.037, footShape - 0.037 - 0.148 * opening);
    float contact = (1.0 - smoothstep(0.007, 0.094, abs(footShape + 0.086))) * shell;
    float edge = smoothstep(-0.021, 0.18, skin);
    float tear = 1.0 - matchHead * smoothstep(0.267, 0.695, y) * smoothstep(0.098, 0.371, fold.x + 2.25 * rushes.z - 0.085);
    float burning = (film * core + shell * (0.112 + 0.558 * oxygen) + bright * 0.154) * (0.019 + 0.981 * oxygen) * crown;
    float oxygenBand = smoothstep(0.071, 0.386, y + 0.26 * rushes.z + 0.092 * strain);
    float density = mantle * tear * (burning * (0.42 + 0.47 * oxygenBand) + blueJet * gas * (0.159 + 0.209 * lighter + 0.024 * shield) * (0.56 + 0.81 * gap) + contact * 0.077);
    density = density * (1.0 - 0.878 * dark) * (1.0 + 0.448 * flare);
    density = density + mantle * tear * (0.029 + 0.108 * lighter) * blueJet * (1.0 - smoothstep(0.08, 0.286, y));

    float taper = 0.116 * smoothstep(0.559, 0.936, y);
    float heat = clamp(0.035 + 0.151 * hot + 0.192 * bright + 0.092 * edge + 0.286 * oxygen + 0.095 * shell +
      0.111 * oxygenBand - taper + 0.158 * fold.z * rush + 0.114 * rushes.x + 0.137 * surge.y, 0.0, 1.0);

    float sinView = length(rayStep.xz);
    vec2 edgeAxis = vec2(rayStep.z, -rayStep.x) / max(0.0001, sinView);
    float span = abs(dot((xz - lean) * stretch, edgeAxis));
    float notch = max(0.0, (0.36 + 0.046 * matchHead + 0.021 * shield) * (1.0 - smoothstep(0.066, 0.396 + 0.027 * shield, y + 0.102 * strain + 0.053 * fold.z)));
    float oxygenGap = (1.0 - smoothstep(notch * 0.089, notch + 0.136, span)) * smoothstep(0.067, 0.186, y)
      * (1.0 - smoothstep(0.38, 0.487, y)) * smoothstep(0.22, 0.96, sinView);
    float waist = smoothstep(0.223, 0.45, y);

    heat = clamp(heat + 0.053 * shell + 0.035 * oxygen + 0.1 * flare - 0.166 * dark - (0.219 - 0.083 * matchHead) * oxygenGap, 0.0, 1.0) * (1.0 - 0.945 * gap);
    density = density * (1.0 - 0.347 * gap) * (1.0 - (0.764 - 0.272 * matchHead) * oxygenGap) * (0.88 + 0.102 * waist);
    float blue = gas * (0.988 + 0.011 * lighter);
    float veil = exp(-r * 5.49) * mantle * 0.007;

    float influence = smoothstep(0.0, 0.36, power) * (0.69 + power * 0.31);
    vec3 tint = mix(fyEdge.rgb, fyBody.rgb, smoothstep(0.0, 0.55, heat));
    tint = mix(tint, fyCore.rgb, pow(smoothstep(0.47, 1.0, heat), 1.6));
    tint = mix(tint * mix(vec3(1.0), vec3(0.978, 1.067, 1.23), fyWind.w * heat), vec3(0.027, 0.37, 2.79), blue);

    float alpha = 1.0 - exp(-opticalStep * (density + veil) * influence);
    vec3 radiance = tint * (0.58 + heat * 0.77) * (0.7 + power * 0.3);
    return vec4(radiance, alpha);
  }

  void main() {
    vec4 res = evalWick(vLocal, vDetail);
    if (res.a < 0.0015) discard;

    // FireyJS displayOutput chord-compensated tone mapping for thin overlapping slices
    float coverage = 1.0 - pow(max(0.0, 1.0 - res.a), fyLayers);
    vec3 mapped = res.rgb * coverage;
    // ACES-like gentle shoulder so highlights glow gold-white instead of harsh clipping
    mapped = mapped / (mapped + vec3(1.65));
    mapped = pow(max(vec3(0.0), mapped), vec3(0.92));

    // Scale alpha back for smooth additive stacking over the dark evening scene
    fragColor = vec4(mapped * (res.a / max(0.0001, coverage)) * 1.15, res.a * 0.96);
  }
`;

/**
 * Creates an instanced FireyJS volumetric flame bank sharing a single draw call.
 */
export function createVolumetricFlameBank(options: FlameBankOptions): VolumetricFlameBank {
  const { maxPorts, sliceCount, flowTexture, rush, opticalDensity, intensity = 1.0, blueBoost = 0.08 } = options;

  const geo = new THREE.InstancedBufferGeometry();
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < sliceCount; i++) {
    const z = (i + 0.5) / sliceCount - 0.5;
    positions.push(-0.5, -0.5, z, 0.5, -0.5, z, 0.5, 0.5, z, -0.5, 0.5, z);
    const j = i * 4;
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3);
  }
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

  const portArr = new Float32Array(maxPorts * 4);
  const extentArr = new Float32Array(maxPorts * 4);
  const leanArr = new Float32Array(maxPorts * 4);

  const portAttr = new THREE.InstancedBufferAttribute(portArr, 4);
  const extentAttr = new THREE.InstancedBufferAttribute(extentArr, 4);
  const leanAttr = new THREE.InstancedBufferAttribute(leanArr, 4);
  portAttr.setUsage(THREE.DynamicDrawUsage);
  extentAttr.setUsage(THREE.DynamicDrawUsage);
  leanAttr.setUsage(THREE.DynamicDrawUsage);

  geo.setAttribute('fyPort', portAttr);
  geo.setAttribute('fyExtent', extentAttr);
  geo.setAttribute('fyLean', leanAttr);
  geo.instanceCount = 0;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 20);

  // Authentic FireyJS `flame` palette in scene-linear space
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      fieldMap: { value: flowTexture },
      fyEye: { value: new THREE.Vector4(0, 4, 8, 0) },
      fyTime: { value: new THREE.Vector4(0, intensity, opticalDensity / sliceCount, 0) },
      fyWind: { value: new THREE.Vector4(0, 0, rush, blueBoost) },
      fyX: { value: new THREE.Vector4(0, 0, 0, 0) },
      fyZ: { value: new THREE.Vector4(0, 0, 0, 1 / sliceCount) },
      fyEdge: { value: new THREE.Vector4(1.86, 0.043, 0.001, 1) },
      fyBody: { value: new THREE.Vector4(5.2, 0.887, 0.031, 1) },
      fyCore: { value: new THREE.Vector4(9.5, 4.8, 1.06, 1) },
      fyLayers: { value: Math.max(1, sliceCount * 0.42) },
    },
    vertexShader: FLAME_VERTEX_SHADER,
    fragmentShader: FLAME_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  mesh.name = 'FireyJS • volumetric-flames';

  const _camPos = new THREE.Vector3();

  return {
    mesh,
    setPort(index, worldX, worldY, worldZ, phase, width, height, depth, power, leanX, leanZ) {
      const o = index * 4;
      portArr[o] = worldX;
      portArr[o + 1] = worldY;
      portArr[o + 2] = worldZ;
      portArr[o + 3] = phase;

      extentArr[o] = width;
      extentArr[o + 1] = height;
      extentArr[o + 2] = depth;
      extentArr[o + 3] = power;

      leanArr[o] = leanX;
      leanArr[o + 1] = leanZ;
      leanArr[o + 2] = 0;
      leanArr[o + 3] = 0;

      portAttr.needsUpdate = true;
      extentAttr.needsUpdate = true;
      leanAttr.needsUpdate = true;
    },
    setInstanceCount(count) {
      geo.instanceCount = count;
    },
    updateUniforms(time, camera, windX, windZ, catchUp, intake) {
      camera.getWorldPosition(_camPos);
      mat.uniforms.fyEye.value.set(_camPos.x, _camPos.y, _camPos.z, 0);
      mat.uniforms.fyTime.value.x = time;
      mat.uniforms.fyWind.value.x = windX;
      mat.uniforms.fyWind.value.y = windZ;
      mat.uniforms.fyX.value.x = catchUp;
      mat.uniforms.fyX.value.y = intake;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Analytical liquid wax meniscus reflection adapted from FireyJS `waxRay` (src/wicks.js).
 * Evaluates the reflected view ray against the luminous wick column inside the melted wax pool.
 */
export function createLiquidWaxPoolMaterial(
  baseProps: THREE.MeshPhysicalMaterialParameters
): {
  material: THREE.MeshPhysicalMaterial;
  waxFlow: THREE.Vector4;
  waxLight: THREE.Vector4;
  updateViewer: (mesh: THREE.Object3D, camera: THREE.Camera) => void;
} {
  const fyViewer = new THREE.Vector4(0, 1, 1, 1);
  const fyWaxFlow = new THREE.Vector4(0, 0, 0, 0);
  const fyWaxLight = new THREE.Vector4(1.0, 0.72, 0.34, 0.0);

  const material = new THREE.MeshPhysicalMaterial(baseProps);
  material.customProgramCacheKey = () => 'fireyjs-wax-pool-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.fyViewer = { value: fyViewer };
    shader.uniforms.fyWaxFlow = { value: fyWaxFlow };
    shader.uniforms.fyWaxLight = { value: fyWaxLight };

    shader.vertexShader =
      'varying vec3 fyWaxPt;\nvarying vec3 fyWaxNorm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfyWaxPt = position;\nfyWaxNorm = normal;'
      );

    shader.fragmentShader =
      'uniform vec4 fyViewer;\nuniform vec4 fyWaxFlow;\nuniform vec4 fyWaxLight;\nvarying vec3 fyWaxPt;\nvarying vec3 fyWaxNorm;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 p = fyWaxPt;
          vec3 n = normalize(fyWaxNorm + vec3(0.0, 0.0001, 0.0));
          vec3 eye = normalize(fyViewer.xyz - p * fyViewer.w);
          vec3 ray = reflect(-eye, n);
          float fresnel = 0.06 + 0.74 * pow(1.0 - clamp(dot(eye, n), 0.0, 1.0), 5.0);
          vec3 response = vec3(0.0);
          for (int i = 0; i < 6; i++) {
            float s = (float(i) + 0.5) / 6.0;
            float h = 0.02 + s * 0.24;
            vec2 shift = h * (fyWaxFlow.xy + s * fyWaxFlow.zw);
            vec3 travel = vec3(shift.x, h, shift.y) - p;
            float distAlong = max(0.0, dot(travel, ray));
            vec3 sep = travel - ray * distAlong;
            float rad = 0.014 + 0.025 * sin(3.14159 * s) + 0.09 * distAlong;
            float spot = exp(-dot(sep, sep) / (rad * rad));
            vec3 tint = mix(vec3(0.07, 0.16, 0.72), fyWaxLight.rgb, smoothstep(0.03, 0.34, s));
            float bright = smoothstep(0.0, 0.25, s) * (1.0 - smoothstep(0.62, 0.96, s));
            response += spot * tint * (0.35 + 0.65 * bright);
          }
          totalEmissiveRadiance += response * (0.12 + fresnel) * fyWaxLight.w;
        }`
      );
  };

  const _inv = new THREE.Matrix4();
  const _viewer = new THREE.Vector3();

  return {
    material,
    waxFlow: fyWaxFlow,
    waxLight: fyWaxLight,
    updateViewer(mesh, camera) {
      _inv.copy(mesh.matrixWorld).invert();
      _viewer.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv);
      fyViewer.set(_viewer.x, _viewer.y, _viewer.z, 1);
    },
  };
}
