import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createFlowTexture, createVolumetricFlameBank } from './fireyCore';
import { createProceduralTextures } from './textures';
import { buildSwedishGustavCake } from './cakeBuilder';
import { buildChristmasEnvironment } from './environmentBuilder';
import { createParticleSystems } from './particles';
import { createSantaFamilyParade } from './santaFamily';
import { NordicAudioEngine } from './audio';
import type {
  CakeDesignId,
  CameraPreset,
  CandleCount,
  SceneCallbacks,
  SceneController,
} from './types';

// Pre-allocated camera presets for crisp full-screen desktop framing
const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  table: {
    pos: new THREE.Vector3(0.75, 2.55, 6.15),
    target: new THREE.Vector3(-0.22, 1.18, -0.55),
  },
  closeup: {
    pos: new THREE.Vector3(1.15, 2.65, 3.25),
    target: new THREE.Vector3(0.0, 1.68, 0.0),
  },
  hearth: {
    pos: new THREE.Vector3(-1.0, 1.65, 2.25),
    target: new THREE.Vector3(-3.8, 1.0, -4.65),
  },
  tv: {
    pos: new THREE.Vector3(-0.53, 1.98, -2.84),
    target: new THREE.Vector3(-1.81, 1.74, -5.55),
  },
  window: {
    pos: new THREE.Vector3(1.8, 2.8, -2.35),
    target: new THREE.Vector3(1.45, 2.25, -7.8),
  },
};

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createNordicCakeScene(
  container: HTMLDivElement,
  callbacks: SceneCallbacks
): SceneController {
  const isSoftwareGl = detectSoftwareGl();
  const audio = new NordicAudioEngine();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    callbacks.onStateChange({
      litCount: 0,
      totalCandles: 7,
      hasLitAny: false,
      matchLit: false,
      wishRevealed: false,
      hurraBeat: 0,
      webglError: 'WebGL could not be initialized on this browser.',
    });
    return {
      setCakeDesign: () => {},
      setCandleCount: () => {},
      setCameraPreset: () => {},
      setMuted: () => {},
      toggleMatch: () => {},
      strikeMatch: () => {},
      putAwayMatch: () => {},
      lightAll: () => {},
      blowOutAll: () => {},
      resetWish: () => {},
      dispose: () => audio.dispose(),
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1322);
  scene.fog = new THREE.FogExp2(0x0d1729, 0.048);

  // Studio environment reflections (brass holders, porcelain glaze, chocolate sheen, lingonberries)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    38,
    (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
    0.1,
    60
  );
  camera.position.copy(CAMERA_PRESETS.table.pos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(CAMERA_PRESETS.table.target);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minAzimuthAngle = -Math.PI * 0.34;
  controls.maxAzimuthAngle = Math.PI * 0.34;
  controls.minDistance = 2.8;
  controls.maxDistance = 7.25;
  controls.minPolarAngle = 0.42;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.update();

  // --- Balanced Warm/Cool Christmas Evening Lighting Rig (≤ 3 shadow casters) ---
  const hemiLight = new THREE.HemisphereLight(0x88aad6, 0x3b2618, 0.85);
  scene.add(hemiLight);

  // Cool twilight moonlight key light coming softly from the frosted window
  const moonKey = new THREE.DirectionalLight(0xaecbff, 1.35);
  moonKey.position.set(-2.4, 5.2, -3.5);
  moonKey.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    moonKey.shadow.mapSize.set(1024, 1024);
    moonKey.shadow.camera.left = -4.2;
    moonKey.shadow.camera.right = 4.2;
    moonKey.shadow.camera.top = 4.2;
    moonKey.shadow.camera.bottom = -4.2;
    moonKey.shadow.camera.near = 1;
    moonKey.shadow.camera.far = 16;
    moonKey.shadow.bias = -0.0005;
    moonKey.shadow.normalBias = 0.025;
  }
  scene.add(moonKey);

  // Gentle warm indoor ambient front fill so the cake stays sculpted even before candles are lit
  const frontFill = new THREE.DirectionalLight(0xffdfb0, 0.58);
  frontFill.position.set(3.2, 3.6, 5.2);
  scene.add(frontFill);

  // Dynamic composite candle light cluster (smoothly rises in warmth & intensity as candles ignite!)
  const candleLight = new THREE.PointLight(0xff9c3e, 0.0, 9.5, 1.5);
  candleLight.position.set(0, 2.55, 0.15);
  scene.add(candleLight);

  const candleRimLight = new THREE.PointLight(0xffbe68, 0.0, 5.5, 1.6);
  candleRimLight.position.set(0, 2.25, 0.65);
  scene.add(candleRimLight);

  const matchLight = new THREE.PointLight(0xffad42, 0.0, 4.2, 1.8);
  scene.add(matchLight);

  // Warm roaring Nordic stone hearth firelight casting rich golden glow across left wall, tree & table
  const fireplaceLight = new THREE.PointLight(0xff842b, 5.2, 15.0, 1.4);
  scene.add(fireplaceLight);

  // --- Procedural Assets, Environment & Cake ---
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures = createProceduralTextures(maxAniso);
  const environment = buildChristmasEnvironment(textures, maxAniso);
  scene.add(environment.root);

  const cake = buildSwedishGustavCake(textures, 'bear');
  cake.rebuildCandles(7);
  scene.add(cake.root);

  const particles = createParticleSystems(textures);
  scene.add(particles.root);

  const santaFamily = createSantaFamilyParade(textures);
  scene.add(santaFamily.root);

  // --- FireyJS Volumetric Flame Banks (1 draw call for candles, 1 draw call for match!) ---
  const flowTexture = createFlowTexture();
  const candleFlames = createVolumetricFlameBank({
    maxPorts: 9,
    sliceCount: isSoftwareGl ? 10 : 18,
    flowTexture,
    rush: 0.34, // sheltered candle wick mode in FireyJS
    opticalDensity: 7.4,
    intensity: 1.08,
    blueBoost: 0.14,
  });
  scene.add(candleFlames.mesh);

  const matchFlame = createVolumetricFlameBank({
    maxPorts: 1,
    sliceCount: isSoftwareGl ? 10 : 16,
    flowTexture,
    rush: 1.15, // live wooden match head mode in FireyJS
    opticalDensity: 8.6,
    intensity: 1.15,
    blueBoost: 0.18,
  });
  scene.add(matchFlame.mesh);

  // Roaring hearth fireplace FireyJS volumetric flame bank!
  const hearthFlames = createVolumetricFlameBank({
    maxPorts: environment.fireplaceFlames.length,
    sliceCount: isSoftwareGl ? 8 : 14,
    flowTexture,
    rush: 0.85,
    opticalDensity: 9.2,
    intensity: 1.25,
    blueBoost: 0.03,
  });
  scene.add(hearthFlames.mesh);
  fireplaceLight.position.copy(environment.fireplaceCenterWorld).add(new THREE.Vector3(0.25, 0.25, 0.65));

  // --- Interactive Live Wooden Matchstick ---
  const matchGroup = new THREE.Group();
  matchGroup.name = 'InteractiveMatchstick';
  const matchStickGeo = new THREE.BoxGeometry(0.036, 0.036, 0.96);
  const matchStickMat = new THREE.MeshStandardMaterial({ color: 0xdec096, roughness: 0.82 });
  const matchStick = new THREE.Mesh(matchStickGeo, matchStickMat);
  matchStick.position.set(0, 0, -0.48);
  matchStick.castShadow = true;
  matchGroup.add(matchStick);

  const matchCharGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10);
  matchCharGeo.rotateX(Math.PI / 2);
  const matchCharMat = new THREE.MeshStandardMaterial({ color: 0x1e1815, roughness: 0.95 });
  const matchChar = new THREE.Mesh(matchCharGeo, matchCharMat);
  matchChar.position.set(0, 0, -0.05);
  matchGroup.add(matchChar);

  const matchTipGeo = new THREE.SphereGeometry(0.032, 12, 10);
  matchTipGeo.scale(0.92, 0.92, 1.38);
  const matchTipMat = new THREE.MeshStandardMaterial({
    color: 0xa12622,
    emissive: new THREE.Color(0xff5e18),
    emissiveIntensity: 0.0,
    roughness: 0.65,
  });
  const matchTipMesh = new THREE.Mesh(matchTipGeo, matchTipMat);
  matchTipMesh.position.set(0, 0, 0.015);
  matchGroup.add(matchTipMesh);

  const matchHaloMat = new THREE.SpriteMaterial({
    map: textures.glowSprite,
    color: 0xffb64f,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const matchHalo = new THREE.Sprite(matchHaloMat);
  matchHalo.position.set(0, 0.16, 0.015);
  matchHalo.scale.set(0.68, 0.78, 1);
  matchGroup.add(matchHalo);

  // Rest position beside matchbox on oak table
  const matchRestPos = new THREE.Vector3(-2.12, 0.08, 1.98);
  matchGroup.position.copy(matchRestPos);
  matchGroup.rotation.set(0, 0.62, 0);
  scene.add(matchGroup);

  // --- Scene State ---
  let currentDesign: CakeDesignId = 'bear';
  let totalCandles: CandleCount = 7;
  let matchLit = false;
  let matchPower = 0;
  let matchCatchUp = 0;
  let hasLitAny = false;
  let hasLitAll = false;
  let wishRevealed = false;
  let hurraBeat: 0 | 1 | 2 | 3 = 0;
  let hoveredCandleIndex = -1;
  let globalWindX = 0;
  let globalWindZ = 0;
  let sweepGustTimer = 0;
  let disposed = false;
  let contextLost = false;
  let frameId = 0;
  let lastTime = performance.now();
  let elapsed = 0;

  // Smooth camera transition target
  let camTargetPos: THREE.Vector3 | null = null;
  let camTargetLook: THREE.Vector3 | null = null;

  controls.addEventListener('start', () => {
    camTargetPos = null;
    camTargetLook = null;
  });

  // Matchstick smooth target position
  const matchTargetPos = matchRestPos.clone();
  const matchTipWorld = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2(99, 99);
  const candlePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -2.28);
  const _planeHit = new THREE.Vector3();
  const _avgLightPos = new THREE.Vector3();
  const _tempVec = new THREE.Vector3();

  // Delayed staggered cascade queue (for Light All & Blow Out sweep!)
  const pendingTimers: number[] = [];
  function clearPendingTimers() {
    for (const id of pendingTimers) window.clearTimeout(id);
    pendingTimers.length = 0;
  }

  function countLitCandles(): number {
    let n = 0;
    for (const c of cake.candles) {
      if (c.state === 'lit' || c.state === 'igniting') n++;
    }
    return n;
  }

  const hurraTimers: number[] = [];
  function clearHurraTimers() {
    for (const id of hurraTimers) window.clearTimeout(id);
    hurraTimers.length = 0;
  }

  function cancelHurraFinale() {
    clearHurraTimers();
    audio.stopHurraTrack();
    if (hurraBeat !== 0) {
      hurraBeat = 0;
    }
    santaFamily.hide();
  }

  function startHurraFinale() {
    if (disposed || (currentDesign !== 'bear' && currentDesign !== 'gustavus')) return;
    clearHurraTimers();
    hurraBeat = 0;
    santaFamily.show();
    audio.playHurraTrack();
    particles.emitSparks(new THREE.Vector3(0, 2.1, -1.65), 28, 1.35);

    const scheduleBeat = (delayMs: number, beat: 1 | 2 | 3) => {
      const id = window.setTimeout(() => {
        if (disposed) return;
        hurraBeat = beat;
        santaFamily.cheer(beat);
        const burstPos = new THREE.Vector3(beat === 2 ? -0.9 : beat === 3 ? 0.0 : 0.9, 2.35, -1.55);
        particles.emitSparks(burstPos, beat === 3 ? 42 : 24, beat === 3 ? 1.55 : 1.25);
        if (beat === 3) {
          particles.emitSparks(new THREE.Vector3(-1.8, 1.75, -1.4), 24, 1.3);
          particles.emitSparks(new THREE.Vector3(1.8, 1.75, -1.4), 24, 1.3);
        }
        emitState();
      }, delayMs);
      hurraTimers.push(id);
    };

    // Synced to the 3. Kickers Hurra track (first shout, clap break, grand finale shout)
    scheduleBeat(1250, 1);
    scheduleBeat(3100, 2);
    scheduleBeat(4800, 3);

    const endId = window.setTimeout(() => {
      if (disposed) return;
      hurraBeat = 0;
      santaFamily.hide();
      emitState();
    }, 9350);
    hurraTimers.push(endId);
  }

  audio.setOnTrackComplete(() => {
    if (!disposed && (currentDesign === 'bear' || currentDesign === 'gustavus')) {
      startHurraFinale();
    }
  });

  function emitState() {
    const litCount = countLitCandles();
    if (totalCandles > 0 && litCount === totalCandles) {
      hasLitAll = true;
    }
    audio.setLitCount(litCount);
    audio.setBirthdaySongPlaying(totalCandles > 0 && litCount === totalCandles);
    callbacks.onStateChange({
      litCount,
      totalCandles,
      hasLitAny,
      matchLit,
      wishRevealed,
      hurraBeat,
      webglError: null,
    });
  }

  function checkWishCondition() {
    if (hasLitAll && countLitCandles() === 0 && !wishRevealed) {
      wishRevealed = true;
      audio.playWishChime();
      callbacks.onWishTriggered();
      emitState();
    }
  }

  function igniteCandle(index: number, silent = false) {
    const c = cake.candles[index];
    if (!c || c.state === 'lit' || c.state === 'igniting') return;
    c.state = 'igniting';
    c.power = Math.max(c.power, 0.28);
    c.emberGlow = 1.0;
    hasLitAny = true;
    wishRevealed = false;
    particles.emitSparks(c.tipWorldPos, 11, 0.92);
    if (!silent) audio.playCandleIgnite();
    emitState();
  }

  function blowCandle(index: number, gustX = 0.65, gustZ = -0.35, silent = false) {
    const c = cake.candles[index];
    if (!c || (c.state !== 'lit' && c.state !== 'igniting')) return;
    c.state = 'extinguishing';
    c.gustX = gustX;
    c.gustZ = gustZ;
    c.emberGlow = 1.0;
    particles.emitSmoke(c.tipWorldPos, 9, gustX, gustZ);
    if (!silent) audio.playCandleBlow(false);
    emitState();
    checkWishCondition();
  }

  function strikeMatch() {
    audio.unlock();
    if (matchLit) return;
    matchLit = true;
    matchPower = 0.35;
    matchCatchUp = 1.0;
    matchCharMat.color.setHex(0x16110e);
    matchTipMat.emissiveIntensity = 2.4;
    matchTargetPos.set(0.0, 2.55, 1.35);
    audio.playMatchStrike();
    matchTipMesh.getWorldPosition(matchTipWorld);
    particles.emitSparks(matchTipWorld, 18, 1.15);
    emitState();
  }

  function putAwayMatch() {
    if (!matchLit) return;
    matchLit = false;
    matchTargetPos.copy(matchRestPos);
    audio.playCandleBlow(false);
    matchTipMesh.getWorldPosition(matchTipWorld);
    particles.emitSmoke(matchTipWorld, 6, 0.2, -0.15);
    emitState();
  }

  function toggleMatch() {
    if (matchLit) putAwayMatch();
    else strikeMatch();
  }

  function lightAll() {
    audio.unlock();
    clearPendingTimers();
    wishRevealed = false;
    const toLight = cake.candles.filter((c) => c.state !== 'lit' && c.state !== 'igniting');
    if (toLight.length === 0) {
      emitState();
      return;
    }
    toLight.forEach((c, order) => {
      const id = window.setTimeout(() => {
        if (!disposed) igniteCandle(c.index, order > 0 && order % 2 === 1);
      }, order * 55);
      pendingTimers.push(id);
    });
  }

  function blowOutAll() {
    audio.unlock();
    clearPendingTimers();
    cancelHurraFinale();
    if (matchLit) {
      matchLit = false;
      matchTargetPos.copy(matchRestPos);
      matchTipMesh.getWorldPosition(matchTipWorld);
      particles.emitSmoke(matchTipWorld, 6, 0.4, -0.2);
    }
    const litIndices = cake.candles
      .filter((c) => c.state === 'lit' || c.state === 'igniting')
      .map((c) => c.index);
    if (litIndices.length === 0) {
      emitState();
      return;
    }

    sweepGustTimer = 0.85;
    audio.playCandleBlow(true);
    litIndices.forEach((idx, order) => {
      const id = window.setTimeout(() => {
        if (!disposed) {
          blowCandle(idx, 1.15, -0.45, true);
        }
      }, order * 65);
      pendingTimers.push(id);
    });
  }

  // --- Pointer / Hover / Click Interaction ---
  function updatePointer(ev: PointerEvent) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
  }

  let pointerDownPos = { x: 0, y: 0 };

  function onPointerMove(ev: PointerEvent) {
    updatePointer(ev);
    raycaster.setFromCamera(pointerNdc, camera);

    // Check candle hover
    const hitTargets = cake.candles.map((c) => c.hitMesh);
    const hits = raycaster.intersectObjects(hitTargets, false);
    if (hits.length > 0) {
      hoveredCandleIndex = hits[0].object.userData.candleIndex as number;
    } else {
      hoveredCandleIndex = -1;
    }

    // Check matchbox and cake Santa hover
    const overBox = raycaster.intersectObject(environment.matchboxHitMesh, false).length > 0;
    const santaHit = cake.getSantaHitMesh();
    const overSanta = santaHit ? raycaster.intersectObject(santaHit, false).length > 0 : false;
    const isInteractive =
      overBox ||
      overSanta ||
      (hoveredCandleIndex >= 0 &&
        ((matchLit && cake.candles[hoveredCandleIndex]?.state !== 'lit') ||
          (!matchLit && cake.candles[hoveredCandleIndex]?.power > 0.25)));
    renderer.domElement.style.cursor = matchLit ? 'crosshair' : isInteractive ? 'pointer' : 'grab';

    // Guide live burning matchstick smoothly over the candle crown plane
    if (matchLit) {
      if (hoveredCandleIndex >= 0) {
        const c = cake.candles[hoveredCandleIndex];
        matchTargetPos.set(c.tipWorldPos.x - 0.14, c.tipWorldPos.y + 0.08, c.tipWorldPos.z + 0.18);
      } else if (raycaster.ray.intersectPlane(candlePlane, _planeHit)) {
        _planeHit.x = THREE.MathUtils.clamp(_planeHit.x, -3.2, 3.2);
        _planeHit.z = THREE.MathUtils.clamp(_planeHit.z, -2.2, 2.8);
        matchTargetPos.copy(_planeHit);
      }
    }
  }

  function onPointerDown(ev: PointerEvent) {
    pointerDownPos = { x: ev.clientX, y: ev.clientY };
    audio.unlock();
    environment.ensureMediaPlaying();
  }

  function onPointerUp(ev: PointerEvent) {
    const moved = Math.hypot(ev.clientX - pointerDownPos.x, ev.clientY - pointerDownPos.y);
    if (moved > 8) return; // User was orbiting the camera

    updatePointer(ev);
    raycaster.setFromCamera(pointerNdc, camera);

    // 1. Clicking the wooden matchbox strikes or puts away the match
    if (raycaster.intersectObject(environment.matchboxHitMesh, false).length > 0) {
      toggleMatch();
      return;
    }

    // 2. Clicking Santa on top of the cake plays/toggles the Christmas Brazilian Dance track
    const santaHit = cake.getSantaHitMesh();
    if (santaHit && raycaster.intersectObject(santaHit, false).length > 0) {
      const started = audio.toggleSantaDance();
      cake.setSantaDancing(started);
      if (started) {
        const santaWorld = new THREE.Vector3();
        santaHit.getWorldPosition(santaWorld);
        particles.emitSparks(santaWorld, 22, 1.15);
      }
      return;
    }

    // 3. Clicking a candle
    const hits = raycaster.intersectObjects(cake.candles.map((c) => c.hitMesh), false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.candleIndex as number;
      const c = cake.candles[idx];
      if (matchLit) {
        if (c.state !== 'lit' && c.state !== 'igniting') {
          igniteCandle(idx);
        } else {
          blowCandle(idx, 0.72, -0.3);
        }
      } else {
        if (c.state === 'lit' || c.state === 'igniting') {
          blowCandle(idx, 0.72, -0.3);
        } else {
          // Friendly convenience: clicking an unlit candle when match is put away strikes match & aims there
          strikeMatch();
          matchTargetPos.set(c.tipWorldPos.x - 0.14, c.tipWorldPos.y + 0.08, c.tipWorldPos.z + 0.18);
        }
      }
    }
  }

  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // --- Resize & WebGL Context Safety ---
  function onResize() {
    if (disposed) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener('resize', onResize);

  function onContextLost(ev: Event) {
    ev.preventDefault();
    contextLost = true;
    callbacks.onStateChange({
      litCount: countLitCandles(),
      totalCandles,
      hasLitAny,
      matchLit,
      wishRevealed,
      hurraBeat,
      webglError: 'WebGL rendering context was interrupted. Attempting to restore…',
    });
  }
  function onContextRestored() {
    contextLost = false;
    emitState();
  }
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  // Pre-warm shaders once on hardware GPUs
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // --- Software WebGL safe pacing ---
  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    if (disposed || contextLost) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    // 1. Damped camera preset glide
    if (camTargetPos && camTargetLook) {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 4.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 4.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 4.2, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, camTargetLook.x, 4.5, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, camTargetLook.y, 4.5, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, camTargetLook.z, 4.5, dt);
      if (camera.position.distanceTo(camTargetPos) < 0.02 && controls.target.distanceTo(camTargetLook) < 0.02) {
        camTargetPos = null;
        camTargetLook = null;
      }
    }
    controls.update();
    // Hard safety clamp keeping camera strictly inside the Nordic living/dining room
    camera.position.z = Math.max(-5.2, Math.min(7.4, camera.position.z));
    camera.position.x = Math.max(-7.6, Math.min(7.6, camera.position.x));
    camera.position.y = Math.max(0.5, Math.min(5.2, camera.position.y));

    // 2. Ambient indoor draft + blow-out sweep gust
    const gustStrength = sweepGustTimer > 0 ? Math.sin((sweepGustTimer / 0.85) * Math.PI) * 0.92 : 0;
    if (sweepGustTimer > 0) sweepGustTimer = Math.max(0, sweepGustTimer - dt);
    globalWindX = 0.035 * Math.sin(elapsed * 0.8) + gustStrength;
    globalWindZ = 0.022 * Math.cos(elapsed * 0.65) - gustStrength * 0.35;

    // 3. Animate wooden matchstick smoothly
    matchGroup.position.x = THREE.MathUtils.damp(matchGroup.position.x, matchTargetPos.x, matchLit ? 12 : 6, dt);
    matchGroup.position.y = THREE.MathUtils.damp(matchGroup.position.y, matchTargetPos.y, matchLit ? 12 : 6, dt);
    matchGroup.position.z = THREE.MathUtils.damp(matchGroup.position.z, matchTargetPos.z, matchLit ? 12 : 6, dt);

    const targetRotX = matchLit ? 0.32 : 0.0;
    const targetRotY = matchLit ? -0.45 : 0.62;
    const targetRotZ = matchLit ? 0.14 : 0.0;
    matchGroup.rotation.x = THREE.MathUtils.damp(matchGroup.rotation.x, targetRotX, 8, dt);
    matchGroup.rotation.y = THREE.MathUtils.damp(matchGroup.rotation.y, targetRotY, 8, dt);
    matchGroup.rotation.z = THREE.MathUtils.damp(matchGroup.rotation.z, targetRotZ, 8, dt);

    matchPower = THREE.MathUtils.damp(matchPower, matchLit ? 1.0 : 0.0, matchLit ? 10 : 8, dt);
    matchCatchUp = THREE.MathUtils.damp(matchCatchUp, 0.0, 2.2, dt);
    matchTipMat.emissiveIntensity = matchPower * 2.2;
    matchHaloMat.opacity = matchPower * 0.46;
    matchTipMesh.getWorldPosition(matchTipWorld);

    if (matchPower > 0.01) {
      matchFlame.setInstanceCount(1);
      matchFlame.setPort(
        0,
        matchTipWorld.x,
        matchTipWorld.y - 0.02,
        matchTipWorld.z,
        3.4,
        0.165,
        0.34,
        0.165,
        matchPower,
        globalWindX * 0.42,
        globalWindZ * 0.42
      );
      matchFlame.updateUniforms(elapsed * 1.15, camera, globalWindX * 0.6, globalWindZ * 0.6, matchCatchUp, 0.1);
      matchLight.position.set(matchTipWorld.x, matchTipWorld.y + 0.14, matchTipWorld.z);
      matchLight.intensity = matchPower * (2.6 + 0.35 * Math.sin(elapsed * 19.0));
    } else {
      matchFlame.setInstanceCount(0);
      matchLight.intensity = 0;
    }

    // 4. Advance candles, update FireyJS volumetric flame bank, and compute dynamic bounce light
    cake.setSantaDancing(audio.isSantaDancePlaying());
    cake.updateCandleVisuals(elapsed, dt, camera, globalWindX, globalWindZ, hoveredCandleIndex, matchLit);

    let activePorts = 0;
    let totalLightPower = 0;
    _avgLightPos.set(0, 0, 0);

    for (const c of cake.candles) {
      if (c.state === 'igniting') {
        c.power = THREE.MathUtils.damp(c.power, 1.0, 7.2, dt);
        if (c.power > 0.96) c.state = 'lit';
      } else if (c.state === 'lit') {
        c.power = THREE.MathUtils.damp(c.power, 1.0, 4.0, dt);
        // Very rare tiny dancing ember lift
        if (Math.random() < dt * 0.22) {
          particles.emitSparks(c.tipWorldPos, 1, 0.42);
        }
      } else if (c.state === 'extinguishing') {
        c.power = THREE.MathUtils.damp(c.power, 0.0, 9.5, dt);
        c.emberGlow = THREE.MathUtils.damp(c.emberGlow, 0.0, 1.35, dt);
        if (c.power < 0.015) {
          c.power = 0;
          c.state = 'unlit';
        }
      } else {
        c.power = 0;
        c.emberGlow = THREE.MathUtils.damp(c.emberGlow, 0.0, 1.1, dt);
      }

      // Smooth gust bend decay
      c.gustX = THREE.MathUtils.damp(c.gustX, 0, 2.8, dt);
      c.gustZ = THREE.MathUtils.damp(c.gustZ, 0, 2.8, dt);
      c.leanX = globalWindX * 0.35 + c.gustX * 0.42 + Math.sin(elapsed * 2.1 + c.flickerSeed) * 0.035;
      c.leanZ = globalWindZ * 0.35 + c.gustZ * 0.42 + Math.cos(elapsed * 1.8 + c.flickerSeed) * 0.025;

      // Auto-light candle if active match flame glides directly over an unlit wick!
      if (matchLit && c.state === 'unlit' && c.power < 0.05) {
        _tempVec.copy(matchTipWorld).sub(c.tipWorldPos);
        if (_tempVec.lengthSq() < 0.072) {
          igniteCandle(c.index);
        }
      }

      if (c.power > 0.01) {
        candleFlames.setPort(
          activePorts++,
          c.tipWorldPos.x,
          c.tipWorldPos.y - 0.022,
          c.tipWorldPos.z,
          c.phase,
          c.flameWidth,
          c.flameHeight,
          c.flameWidth,
          c.power,
          c.leanX,
          c.leanZ
        );
        totalLightPower += c.power;
        _avgLightPos.addScaledVector(c.tipWorldPos, c.power);
      }
    }

    candleFlames.setInstanceCount(activePorts);
    candleFlames.updateUniforms(elapsed, camera, globalWindX * 0.32, globalWindZ * 0.32, 0.0, 0.05);

    if (totalLightPower > 0.01) {
      _avgLightPos.divideScalar(totalLightPower);
      candleLight.position.set(_avgLightPos.x, _avgLightPos.y + 0.18, _avgLightPos.z);
      candleRimLight.position.set(_avgLightPos.x * 0.6, _avgLightPos.y - 0.1, _avgLightPos.z + 0.85);
      const flicker = 0.94 + 0.06 * Math.sin(elapsed * 8.2) + 0.04 * Math.sin(elapsed * 15.7);
      candleLight.intensity = Math.min(8.5, totalLightPower * 1.45) * flicker;
      candleRimLight.intensity = Math.min(3.8, totalLightPower * 0.62) * flicker;
    } else {
      candleLight.intensity = THREE.MathUtils.damp(candleLight.intensity, 0, 6, dt);
      candleRimLight.intensity = THREE.MathUtils.damp(candleRimLight.intensity, 0, 6, dt);
    }

    // 5. Animate roaring Nordic stone fireplace flames, embers & warm hearth light
    hearthFlames.setInstanceCount(environment.fireplaceFlames.length);
    for (let f = 0; f < environment.fireplaceFlames.length; f++) {
      const slot = environment.fireplaceFlames[f];
      const swayX = 0.09 * Math.sin(elapsed * 3.1 + slot.phase);
      const swayZ = 0.06 * Math.cos(elapsed * 2.4 + slot.phase);
      const pulse = 0.92 + 0.08 * Math.sin(elapsed * 6.8 + slot.phase);
      hearthFlames.setPort(
        f,
        slot.worldPos.x,
        slot.worldPos.y,
        slot.worldPos.z,
        slot.phase,
        slot.width,
        slot.height * pulse,
        slot.width,
        1.0,
        swayX,
        swayZ
      );
    }
    hearthFlames.updateUniforms(elapsed * 1.35, camera, 0.08, -0.05, 0.18, 0.12);
    const hFlicker = 0.9 + 0.1 * Math.sin(elapsed * 7.8) + 0.07 * Math.sin(elapsed * 13.4);
    fireplaceLight.intensity = 6.2 * hFlicker;
    if (Math.random() < dt * 2.4) {
      particles.emitSparks(environment.fireplaceCenterWorld, 1, 0.72);
    }

    // 6. Update Santa Family finale parade, outdoor bokeh twinkle & particles
    santaFamily.update(elapsed, dt);
    environment.update(elapsed);
    particles.update(elapsed, dt, globalWindX, globalWindZ);

    renderer.render(scene, camera);

    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);
  }

  // Initial state sync & boot
  emitState();
  lastTime = performance.now();
  frameId = requestAnimationFrame(tick);

  return {
    setCakeDesign(design: CakeDesignId) {
      cancelHurraFinale();
      audio.stopSantaDance();
      cake.setSantaDancing(false);
      audio.resetTrackCompletion();
      currentDesign = design;
      const litStates = cake.candles.map((c) => c.state);
      cake.setDesign(design);
      audio.setBirthdaySongMode(
        design === 'gingerbread' ? 'musicbox' : design === 'daisy' ? 'feliz' : 'track'
      );
      const rebuilt = cake.rebuildCandles(totalCandles);
      rebuilt.forEach((c, i) => {
        if (litStates[i] === 'lit' || litStates[i] === 'igniting') {
          c.state = 'lit';
          c.power = 1.0;
          c.emberGlow = 1.0;
        }
      });
      emitState();
    },
    setCandleCount(count: CandleCount) {
      clearPendingTimers();
      cancelHurraFinale();
      audio.resetTrackCompletion();
      totalCandles = count;
      hasLitAny = false;
      hasLitAll = false;
      wishRevealed = false;
      cake.rebuildCandles(count);
      emitState();
    },
    setCameraPreset(preset: CameraPreset) {
      const target = CAMERA_PRESETS[preset];
      camTargetPos = target.pos.clone();
      camTargetLook = target.target.clone();
    },
    setMuted(muted: boolean) {
      audio.setMuted(muted);
    },
    toggleMatch,
    strikeMatch,
    putAwayMatch,
    lightAll,
    blowOutAll,
    resetWish() {
      wishRevealed = false;
      hasLitAll = totalCandles > 0 && countLitCandles() === totalCandles;
      emitState();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      clearPendingTimers();
      clearHurraTimers();
      audio.setOnTrackComplete(null);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      candleFlames.dispose();
      matchFlame.dispose();
      hearthFlames.dispose();
      flowTexture.dispose();
      cake.dispose();
      santaFamily.dispose();
      environment.dispose();
      particles.dispose();
      textures.dispose();
      envTex.dispose();
      audio.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
