import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface ProceduralTextureSet {
  woodAlbedo: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  linenAlbedo: THREE.CanvasTexture;
  linenBump: THREE.CanvasTexture;
  porcelainRim: THREE.CanvasTexture;
  sugarRoughness: THREE.CanvasTexture;
  sugarBump: THREE.CanvasTexture;
  frostGlass: THREE.CanvasTexture;
  matchboxLabel: THREE.CanvasTexture;
  doilyMap: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  snowSprite: THREE.CanvasTexture;
  bokehSprite: THREE.CanvasTexture;
  waxSubsurface: THREE.CanvasTexture;
  // New reference-matched cake design textures
  gustavusCrownTop: THREE.CanvasTexture;
  gustavusSide: THREE.CanvasTexture;
  swedishFlag: THREE.CanvasTexture;
  daisyBlueSugar: THREE.CanvasTexture;
  bearStripesWall: THREE.CanvasTexture;
  gingerCreamWall: THREE.CanvasTexture;
  gingerRibbon: THREE.CanvasTexture;
  gingerSign: THREE.CanvasTexture;
  sweaterFront: THREE.CanvasTexture;
  stoneWallAlbedo: THREE.CanvasTexture;
  stoneWallBump: THREE.CanvasTexture;
  emberBed: THREE.CanvasTexture;
  mengxiGoldSign: THREE.CanvasTexture;
  nordicPlatePattern: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const all: THREE.Texture[] = [];

  const register = (canvas: HTMLCanvasElement, srgb: boolean, repeatX = 1, repeatY = 1): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, maxAnisotropy);
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.needsUpdate = true;
    all.push(tex);
    return tex;
  };

  // 1. Rich dark Nordic oak wood tabletop
  const woodSize = 512;
  const woodC = document.createElement('canvas');
  woodC.width = woodSize;
  woodC.height = woodSize;
  const wctx = woodC.getContext('2d')!;
  const wrand = seededRand(42);
  wctx.fillStyle = '#3b2416';
  wctx.fillRect(0, 0, woodSize, woodSize);
  const planks = 6;
  const ph = woodSize / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    const toneShift = (wrand() - 0.5) * 18;
    wctx.fillStyle = `rgb(${Math.round(58 + toneShift)},${Math.round(36 + toneShift * 0.65)},${Math.round(23 + toneShift * 0.45)})`;
    wctx.fillRect(0, y0, woodSize, ph);
    for (let i = 0; i < 65; i++) {
      const gy = y0 + wrand() * ph;
      const alpha = 0.06 + wrand() * 0.14;
      wctx.strokeStyle = wrand() > 0.35 ? `rgba(22,12,6,${alpha})` : `rgba(110,72,44,${alpha * 0.7})`;
      wctx.lineWidth = 0.8 + wrand() * 2.2;
      wctx.beginPath();
      wctx.moveTo(0, gy);
      const wave = (wrand() - 0.5) * 6;
      wctx.bezierCurveTo(woodSize * 0.33, gy + wave, woodSize * 0.66, gy - wave, woodSize, gy + (wrand() - 0.5) * 3);
      wctx.stroke();
    }
    wctx.fillStyle = 'rgba(12,7,4,0.75)';
    wctx.fillRect(0, y0, woodSize, 2);
  }
  const woodAlbedo = register(woodC, true, 2, 1.5);

  const woodRC = document.createElement('canvas');
  woodRC.width = 256;
  woodRC.height = 256;
  const wrctx = woodRC.getContext('2d')!;
  wrctx.fillStyle = '#9e9e9e';
  wrctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const v = Math.round(130 + wrand() * 70);
    wrctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    wrctx.fillRect(0, wrand() * 256, 256, 1 + wrand() * 3);
  }
  const woodRoughness = register(woodRC, false, 2, 1.5);

  const woodBC = document.createElement('canvas');
  woodBC.width = 256;
  woodBC.height = 256;
  const wbctx = woodBC.getContext('2d')!;
  wbctx.fillStyle = '#808080';
  wbctx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < planks; p++) {
    wbctx.fillStyle = '#262626';
    wbctx.fillRect(0, (p * 256) / planks, 256, 1.8);
  }
  for (let i = 0; i < 200; i++) {
    const v = Math.round(96 + wrand() * 64);
    wbctx.fillStyle = `rgba(${v},${v},${v},0.24)`;
    wbctx.fillRect(0, wrand() * 256, 256, 1);
  }
  const woodBump = register(woodBC, false, 2, 1.5);

  // 2. Dark woven Nordic linen table runner
  const linC = document.createElement('canvas');
  linC.width = 256;
  linC.height = 256;
  const lctx = linC.getContext('2d')!;
  lctx.fillStyle = '#26272e';
  lctx.fillRect(0, 0, 256, 256);
  const lrand = seededRand(99);
  for (let i = 0; i < 256; i += 3) {
    lctx.fillStyle = i % 6 === 0 ? 'rgba(255,244,225,0.045)' : 'rgba(0,0,0,0.12)';
    lctx.fillRect(i, 0, 1.4, 256);
    lctx.fillRect(0, i, 256, 1.4);
  }
  lctx.fillStyle = 'rgba(218,198,162,0.18)';
  lctx.fillRect(14, 0, 4, 256);
  lctx.fillRect(238, 0, 4, 256);
  lctx.fillStyle = 'rgba(158,42,43,0.28)';
  lctx.fillRect(22, 0, 2, 256);
  lctx.fillRect(232, 0, 2, 256);
  for (let i = 0; i < 180; i++) {
    lctx.fillStyle = `rgba(255,255,255,${lrand() * 0.02})`;
    lctx.fillRect(lrand() * 256, lrand() * 256, 2, 2);
  }
  const linenAlbedo = register(linC, true, 1, 2);

  const linBC = document.createElement('canvas');
  linBC.width = 128;
  linBC.height = 128;
  const lbctx = linBC.getContext('2d')!;
  lbctx.fillStyle = '#808080';
  lbctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 3) {
    for (let x = 0; x < 128; x += 3) {
      lbctx.fillStyle = ((x + y) / 3) % 2 === 0 ? '#9b9b9b' : '#636363';
      lbctx.fillRect(x, y, 2, 2);
    }
  }
  const linenBump = register(linBC, false, 4, 8);

  // 3. Gustavsberg-inspired porcelain pedestal plate
  const porcC = document.createElement('canvas');
  porcC.width = 512;
  porcC.height = 512;
  const pctx = porcC.getContext('2d')!;
  const pgrad = pctx.createRadialGradient(256, 256, 40, 256, 256, 256);
  pgrad.addColorStop(0, '#fcf8f0');
  pgrad.addColorStop(0.76, '#f4ede0');
  pgrad.addColorStop(0.95, '#e8dcc8');
  pgrad.addColorStop(1, '#d8c5a1');
  pctx.fillStyle = pgrad;
  pctx.fillRect(0, 0, 512, 512);
  pctx.strokeStyle = '#2d4b7a';
  pctx.lineWidth = 4;
  pctx.beginPath();
  pctx.arc(256, 256, 224, 0, Math.PI * 2);
  pctx.stroke();
  pctx.strokeStyle = 'rgba(45,75,122,0.55)';
  pctx.lineWidth = 1.6;
  pctx.beginPath();
  pctx.arc(256, 256, 214, 0, Math.PI * 2);
  pctx.stroke();
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    pctx.fillStyle = i % 2 === 0 ? '#2f5082' : '#c99d4c';
    pctx.beginPath();
    pctx.arc(256 + Math.cos(a) * 234, 256 + Math.sin(a) * 234, i % 2 === 0 ? 3.8 : 2.3, 0, Math.PI * 2);
    pctx.fill();
  }
  pctx.strokeStyle = '#c89b4b';
  pctx.lineWidth = 7;
  pctx.beginPath();
  pctx.arc(256, 256, 248, 0, Math.PI * 2);
  pctx.stroke();
  const porcelainRim = register(porcC, true);

  // 4. Powdered-sugar roughness & bump
  const sugRC = document.createElement('canvas');
  sugRC.width = 512;
  sugRC.height = 512;
  const srctx = sugRC.getContext('2d')!;
  const srand = seededRand(777);
  srctx.fillStyle = '#c8c8c8';
  srctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = srand() > 0.55 ? 248 : 168;
    srctx.fillStyle = `rgba(${v},${v},${v},${0.16 + srand() * 0.25})`;
    srctx.fillRect(srand() * 512, srand() * 512, 1.5 + srand() * 2, 1.5 + srand() * 2);
  }
  const sugarRoughness = register(sugRC, false, 2, 2);

  const sugBC = document.createElement('canvas');
  sugBC.width = 512;
  sugBC.height = 512;
  const sbctx = sugBC.getContext('2d')!;
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7000; i++) {
    const v = srand() > 0.45 ? 195 : 108;
    sbctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    sbctx.beginPath();
    sbctx.arc(srand() * 512, srand() * 512, 0.8 + srand() * 1.8, 0, Math.PI * 2);
    sbctx.fill();
  }
  const sugarBump = register(sugBC, false, 2, 2);

  // 5. Lace paper doily
  const doilyC = document.createElement('canvas');
  doilyC.width = 512;
  doilyC.height = 512;
  const dctx = doilyC.getContext('2d')!;
  dctx.clearRect(0, 0, 512, 512);
  dctx.fillStyle = '#f6efe4';
  dctx.beginPath();
  dctx.arc(256, 256, 212, 0, Math.PI * 2);
  dctx.fill();
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    dctx.beginPath();
    dctx.arc(256 + Math.cos(a) * 212, 256 + Math.sin(a) * 212, 16, 0, Math.PI * 2);
    dctx.fill();
  }
  dctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    dctx.beginPath();
    dctx.arc(256 + Math.cos(a) * 212, 256 + Math.sin(a) * 212, 6, 0, Math.PI * 2);
    dctx.fill();
    dctx.beginPath();
    dctx.arc(256 + Math.cos(a + 0.065) * 194, 256 + Math.sin(a + 0.065) * 194, 3.2, 0, Math.PI * 2);
    dctx.fill();
  }
  dctx.globalCompositeOperation = 'source-over';
  const doilyMap = register(doilyC, true);

  // 6. Frosty windowpane vignette crystals
  const frostC = document.createElement('canvas');
  frostC.width = 512;
  frostC.height = 512;
  const fctx = frostC.getContext('2d')!;
  const frand = seededRand(2026);
  for (const [cxp, cyp] of [[0, 0], [512, 0], [0, 512], [512, 512]]) {
    const fg = fctx.createRadialGradient(cxp, cyp, 10, cxp, cyp, 165);
    fg.addColorStop(0, 'rgba(220,235,252,0.52)');
    fg.addColorStop(0.55, 'rgba(210,228,248,0.16)');
    fg.addColorStop(1, 'rgba(210,228,248,0.0)');
    fctx.fillStyle = fg;
    fctx.fillRect(0, 0, 512, 512);
  }
  for (let i = 0; i < 65; i++) {
    const x = frand() * 512;
    const y = 512 - frand() * 72;
    fctx.strokeStyle = `rgba(235,244,255,${0.12 + frand() * 0.22})`;
    fctx.lineWidth = 0.8 + frand() * 1.1;
    fctx.beginPath();
    fctx.moveTo(x, y);
    fctx.lineTo(x + (frand() - 0.5) * 34, y - frand() * 28);
    fctx.stroke();
  }
  const frostGlass = register(frostC, true);

  // 7. Matchbox label
  const mC = document.createElement('canvas');
  mC.width = 512;
  mC.height = 256;
  const mctx = mC.getContext('2d')!;
  mctx.fillStyle = '#efe1c2';
  mctx.fillRect(0, 0, 512, 256);
  mctx.strokeStyle = '#9e2a2b';
  mctx.lineWidth = 10;
  mctx.strokeRect(18, 18, 476, 220);
  mctx.strokeStyle = '#1f2d47';
  mctx.lineWidth = 3;
  mctx.strokeRect(32, 32, 448, 192);
  mctx.fillStyle = '#1f2d47';
  mctx.beginPath();
  mctx.arc(256, 128, 66, 0, Math.PI * 2);
  mctx.fill();
  mctx.fillStyle = '#e8b954';
  mctx.beginPath();
  mctx.moveTo(256, 78);
  mctx.quadraticCurveTo(286, 124, 256, 174);
  mctx.quadraticCurveTo(226, 124, 256, 78);
  mctx.fill();
  mctx.fillStyle = '#1f2d47';
  mctx.font = '600 22px Georgia, serif';
  mctx.textAlign = 'center';
  mctx.fillText('NORDIC', 112, 122);
  mctx.fillText('GUSTAV', 400, 122);
  mctx.fillStyle = '#9e2a2b';
  mctx.font = '500 16px Georgia, serif';
  mctx.fillText('TÄNDSTICKOR', 256, 212);
  mctx.fillText('1926', 112, 148);
  mctx.fillText('EVE', 400, 148);
  const matchboxLabel = register(mC, true);

  // 8-13. Sprites & shadows
  const shC = document.createElement('canvas');
  shC.width = 256;
  shC.height = 256;
  const shctx = shC.getContext('2d')!;
  const shg = shctx.createRadialGradient(128, 128, 16, 128, 128, 124);
  shg.addColorStop(0, 'rgba(6,4,3,0.68)');
  shg.addColorStop(0.55, 'rgba(6,4,3,0.34)');
  shg.addColorStop(1, 'rgba(6,4,3,0)');
  shctx.fillStyle = shg;
  shctx.fillRect(0, 0, 256, 256);
  const contactShadow = register(shC, true);

  const glC = document.createElement('canvas');
  glC.width = 128;
  glC.height = 128;
  const glctx = glC.getContext('2d')!;
  const glg = glctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glg.addColorStop(0, 'rgba(255,244,210,1)');
  glg.addColorStop(0.22, 'rgba(255,180,75,0.62)');
  glg.addColorStop(0.52, 'rgba(255,112,24,0.18)');
  glg.addColorStop(1, 'rgba(255,80,10,0)');
  glctx.fillStyle = glg;
  glctx.fillRect(0, 0, 128, 128);
  const glowSprite = register(glC, true);

  const smC = document.createElement('canvas');
  smC.width = 128;
  smC.height = 128;
  const smctx = smC.getContext('2d')!;
  const smrand = seededRand(505);
  for (let i = 0; i < 6; i++) {
    const ox = 64 + (smrand() - 0.5) * 24;
    const oy = 64 + (smrand() - 0.5) * 24;
    const r = 34 + smrand() * 18;
    const smg = smctx.createRadialGradient(ox, oy, 2, ox, oy, r);
    smg.addColorStop(0, 'rgba(225,232,244,0.22)');
    smg.addColorStop(0.55, 'rgba(182,194,214,0.09)');
    smg.addColorStop(1, 'rgba(150,162,182,0)');
    smctx.fillStyle = smg;
    smctx.beginPath();
    smctx.arc(ox, oy, r, 0, Math.PI * 2);
    smctx.fill();
  }
  const smokeSprite = register(smC, true);

  const snC = document.createElement('canvas');
  snC.width = 64;
  snC.height = 64;
  const snctx = snC.getContext('2d')!;
  const sng = snctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  sng.addColorStop(0, 'rgba(248,252,255,0.95)');
  sng.addColorStop(0.42, 'rgba(222,236,255,0.52)');
  sng.addColorStop(1, 'rgba(200,220,255,0)');
  snctx.fillStyle = sng;
  snctx.fillRect(0, 0, 64, 64);
  const snowSprite = register(snC, true);

  const bkC = document.createElement('canvas');
  bkC.width = 128;
  bkC.height = 128;
  const bkctx = bkC.getContext('2d')!;
  const bkg = bkctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  bkg.addColorStop(0, 'rgba(255,238,196,0.52)');
  bkg.addColorStop(0.68, 'rgba(255,212,138,0.42)');
  bkg.addColorStop(0.84, 'rgba(255,226,162,0.72)');
  bkg.addColorStop(0.93, 'rgba(255,190,100,0.18)');
  bkg.addColorStop(1, 'rgba(255,170,80,0)');
  bkctx.fillStyle = bkg;
  bkctx.beginPath();
  bkctx.arc(64, 64, 60, 0, Math.PI * 2);
  bkctx.fill();
  const bokehSprite = register(bkC, true);

  const waxC = document.createElement('canvas');
  waxC.width = 128;
  waxC.height = 256;
  const wxctx = waxC.getContext('2d')!;
  const wxg = wxctx.createLinearGradient(0, 0, 0, 256);
  wxg.addColorStop(0, 'rgba(255,226,158,1)');
  wxg.addColorStop(0.18, 'rgba(255,152,48,0.76)');
  wxg.addColorStop(0.45, 'rgba(182,78,18,0.28)');
  wxg.addColorStop(0.75, 'rgba(60,22,4,0.05)');
  wxg.addColorStop(1, 'rgba(0,0,0,0)');
  wxctx.fillStyle = wxg;
  wxctx.fillRect(0, 0, 128, 256);
  const waxSubsurface = register(waxC, true);

  // =========================================================================
  // NEW REFERENCE-MATCHED CAKE TEXTURES
  // =========================================================================

  // 14. Gustavus Cake Top (Reference 1: warm butter-yellow marzipan, heavy cocoa powder dusting, crisp stenciled 3-point royal crown!)
  const gcC = document.createElement('canvas');
  gcC.width = 1024;
  gcC.height = 1024;
  const gctx = gcC.getContext('2d')!;
  const grand = seededRand(1632);
  gctx.fillStyle = '#e7cf77';
  gctx.fillRect(0, 0, 1024, 1024);

  // Subtle marzipan grain
  for (let i = 0; i < 6500; i++) {
    const shade = grand() > 0.5 ? 'rgba(248,236,166,0.16)' : 'rgba(195,164,74,0.14)';
    gctx.fillStyle = shade;
    gctx.fillRect(grand() * 1024, grand() * 1024, 2 + grand() * 3, 2 + grand() * 3);
  }

  // Heavy speckled cocoa powder dusting across top dome, fading softly toward outer rim
  for (let i = 0; i < 42000; i++) {
    const ang = grand() * Math.PI * 2;
    const rad = Math.pow(grand(), 0.78) * 490;
    const x = 512 + Math.cos(ang) * rad;
    const y = 512 + Math.sin(ang) * rad;
    const density = Math.max(0, 1 - Math.pow(rad / 490, 2.3));
    if (grand() > density * 0.96) continue;
    const dark = grand() > 0.35;
    gctx.fillStyle = dark
      ? `rgba(74, 34, 14, ${0.42 + grand() * 0.42})`
      : `rgba(116, 62, 26, ${0.28 + grand() * 0.36})`;
    const sz = 1.6 + grand() * 4.2;
    gctx.fillRect(x, y, sz, sz);
  }

  // Soft cocoa base wash in center
  const cwash = gctx.createRadialGradient(512, 512, 20, 512, 512, 420);
  cwash.addColorStop(0, 'rgba(68, 30, 11, 0.52)');
  cwash.addColorStop(0.68, 'rgba(84, 38, 16, 0.34)');
  cwash.addColorStop(1, 'rgba(84, 38, 16, 0)');
  gctx.fillStyle = cwash;
  gctx.fillRect(0, 0, 1024, 1024);

  // Stenciled crisp bare butter-yellow 3-point royal crown (exact Janeling cake reference silhouette!)
  gctx.save();
  gctx.translate(512, 535);
  gctx.fillStyle = '#ebd57c';
  gctx.beginPath();
  gctx.moveTo(-162, 118); // bottom left base
  gctx.quadraticCurveTo(0, 100, 162, 118); // gently curved base
  gctx.quadraticCurveTo(188, 14, 218, -68); // right flaring horn
  gctx.quadraticCurveTo(138, -58, 86, -12); // right valley
  gctx.quadraticCurveTo(50, -108, 0, -172); // center royal peak
  gctx.quadraticCurveTo(-50, -108, -86, -12); // left valley
  gctx.quadraticCurveTo(-138, -58, -218, -68); // left flaring horn
  gctx.quadraticCurveTo(-188, 14, -162, 118);
  gctx.closePath();
  gctx.fill();

  // Very subtle inner almond paste speckle inside the un-dusted crown stencil
  gctx.clip();
  for (let i = 0; i < 1200; i++) {
    gctx.fillStyle = grand() > 0.5 ? 'rgba(255,248,195,0.2)' : 'rgba(182,148,58,0.12)';
    gctx.fillRect((grand() - 0.5) * 460, (grand() - 0.5) * 320, 2.5, 2.5);
  }
  gctx.restore();
  const gustavusCrownTop = register(gcC, true);

  // Gustavus soft marzipan lower skirt texture (yellow fading up to cocoa mist)
  const gsC = document.createElement('canvas');
  gsC.width = 512;
  gsC.height = 256;
  const gsctx = gsC.getContext('2d')!;
  const gsGrad = gsctx.createLinearGradient(0, 0, 0, 256);
  gsGrad.addColorStop(0, '#5a2b14');
  gsGrad.addColorStop(0.28, '#9b6b34');
  gsGrad.addColorStop(0.58, '#ddc46c');
  gsGrad.addColorStop(1, '#cfb358');
  gsctx.fillStyle = gsGrad;
  gsctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 9500; i++) {
    const x = grand() * 512;
    const y = grand() * 256;
    const f = 1 - y / 256;
    if (grand() < f * f * 0.92) {
      gsctx.fillStyle = `rgba(68,30,12,${0.25 + grand() * 0.45})`;
      gsctx.fillRect(x, y, 2 + grand() * 2.5, 2 + grand() * 2.5);
    } else {
      gsctx.fillStyle = 'rgba(246,228,154,0.12)';
      gsctx.fillRect(x, y, 2, 2);
    }
  }
  const gustavusSide = register(gsC, true, 2, 1);

  // 15. Official Swedish National Flag (#006AA7 blue, #FECC00 yellow Nordic cross, 5:2:9 x 4:2:4)
  const sfC = document.createElement('canvas');
  sfC.width = 320;
  sfC.height = 200;
  const sfctx = sfC.getContext('2d')!;
  sfctx.fillStyle = '#006AA7';
  sfctx.fillRect(0, 0, 320, 200);
  sfctx.fillStyle = '#FECC00';
  // Vertical bar at 5/16..7/16
  sfctx.fillRect(100, 0, 40, 200);
  // Horizontal bar at 4/10..6/10
  sfctx.fillRect(0, 80, 320, 40);
  // Subtle fabric weave sheen
  for (let y = 0; y < 200; y += 4) {
    sfctx.fillStyle = 'rgba(255,255,255,0.035)';
    sfctx.fillRect(0, y, 320, 1);
  }
  const swedishFlag = register(sfC, true);

  // 16. Reference 2: Dusty slate-blue frosted marzipan with shimmering white powdered sugar
  const dbC = document.createElement('canvas');
  dbC.width = 512;
  dbC.height = 512;
  const dbctx = dbC.getContext('2d')!;
  const dbrand = seededRand(882);
  dbctx.fillStyle = '#476a8c';
  dbctx.fillRect(0, 0, 512, 512);
  // Subtle top frosty brightening gradient
  const dbWash = dbctx.createRadialGradient(256, 256, 20, 256, 256, 280);
  dbWash.addColorStop(0, 'rgba(220,234,248,0.42)');
  dbWash.addColorStop(0.55, 'rgba(130,165,198,0.16)');
  dbWash.addColorStop(1, 'rgba(38,62,88,0.18)');
  dbctx.fillStyle = dbWash;
  dbctx.fillRect(0, 0, 512, 512);
  // Fine powdered sugar sparkle dusting
  for (let i = 0; i < 24000; i++) {
    const x = dbrand() * 512;
    const y = dbrand() * 512;
    const dist = Math.hypot(x - 256, y - 256) / 256;
    const alpha = (0.14 + dbrand() * 0.42) * Math.max(0.22, 1 - dist * 0.52);
    dbctx.fillStyle = dbrand() > 0.25 ? `rgba(244,249,255,${alpha})` : `rgba(38,62,92,${alpha * 0.5})`;
    dbctx.fillRect(x, y, 1.3 + dbrand() * 1.9, 1.3 + dbrand() * 1.9);
  }
  const daisyBlueSugar = register(dbC, true);

  // 17. Double-deck Bear cake lower tier wall (crisp full-height vertical red & white stripes)
  const btC = document.createElement('canvas');
  btC.width = 1024;
  btC.height = 512;
  const btctx = btC.getContext('2d')!;
  btctx.fillStyle = '#faf6f0';
  btctx.fillRect(0, 0, 1024, 512);
  const stripeCount = 16;
  const sw = 1024 / stripeCount;
  btctx.fillStyle = '#cb2824';
  for (let i = 0; i < stripeCount; i += 2) {
    btctx.fillRect(i * sw, 0, sw, 512);
  }
  // Subtle vertical sheen at stripe edges
  for (let i = 0; i < stripeCount; i++) {
    btctx.fillStyle = 'rgba(0,0,0,0.035)';
    btctx.fillRect(i * sw, 0, 2, 512);
  }
  const bearStripesWall = register(btC, true);

  // 18. Reference 4: Gingerbread Village cream wall + warm toasted biscuit lower shade
  const gvC = document.createElement('canvas');
  gvC.width = 512;
  gvC.height = 512;
  const gvctx = gvC.getContext('2d')!;
  const gvGrad = gvctx.createLinearGradient(0, 0, 0, 512);
  gvGrad.addColorStop(0, '#f7f1e6');
  gvGrad.addColorStop(0.55, '#ede2cf');
  gvGrad.addColorStop(0.84, '#d3af82');
  gvGrad.addColorStop(1, '#c59d6f');
  gvctx.fillStyle = gvGrad;
  gvctx.fillRect(0, 0, 512, 512);
  const gvrand = seededRand(1225);
  for (let i = 0; i < 4000; i++) {
    gvctx.fillStyle = gvrand() > 0.5 ? 'rgba(255,250,240,0.18)' : 'rgba(138,94,52,0.08)';
    gvctx.fillRect(gvrand() * 512, gvrand() * 512, 3 + gvrand() * 8, 2 + gvrand() * 4);
  }
  const gingerCreamWall = register(gvC, true);

  // Red & white striped lower candy ribbon for Gingerbread Village cake
  const grC = document.createElement('canvas');
  grC.width = 512;
  grC.height = 128;
  const grctx = grC.getContext('2d')!;
  grctx.fillStyle = '#c42622';
  grctx.fillRect(0, 0, 512, 128);
  grctx.fillStyle = '#f8f2e8';
  for (let y = 10; y < 128; y += 22) {
    grctx.fillRect(0, y, 512, 9);
  }
  const gingerRibbon = register(grC, true, 4, 1);

  // Painted cookie sign "Merry Christmas"
  const gsgnC = document.createElement('canvas');
  gsgnC.width = 320;
  gsgnC.height = 180;
  const sgn = gsgnC.getContext('2d')!;
  sgn.fillStyle = '#b47846';
  sgn.fillRect(0, 0, 320, 180);
  // Subtle wood/gingerbread cookie grain border
  sgn.strokeStyle = '#7e4e2a';
  sgn.lineWidth = 10;
  sgn.strokeRect(5, 5, 310, 170);
  // White snowy scalloped icing cap across top edge
  sgn.fillStyle = '#faf5ed';
  sgn.beginPath();
  sgn.moveTo(0, 0);
  sgn.lineTo(320, 0);
  sgn.lineTo(320, 36);
  for (let x = 320; x >= 0; x -= 40) {
    sgn.quadraticCurveTo(x - 20, 54 + (x % 80 === 0 ? 6 : 0), x - 40, 34);
  }
  sgn.closePath();
  sgn.fill();
  sgn.fillStyle = '#fffaf0';
  sgn.font = 'bold 44px Georgia, serif';
  sgn.textAlign = 'center';
  sgn.fillText('Merry', 160, 102);
  sgn.font = 'bold 38px Georgia, serif';
  sgn.fillText('Christmas', 160, 148);
  const gingerSign = register(gsgnC, true);

  // White knitted holiday sweater icing cookie reading "Merry Christmas"
  const swC = document.createElement('canvas');
  swC.width = 256;
  swC.height = 256;
  const swctx = swC.getContext('2d')!;
  swctx.fillStyle = '#f8f4ee';
  swctx.fillRect(0, 0, 256, 256);
  swctx.fillStyle = '#a82222';
  swctx.fillRect(0, 0, 256, 26); // collar trim
  swctx.fillRect(0, 230, 256, 26); // hem trim
  swctx.fillStyle = '#a82222';
  swctx.font = 'italic bold 36px Georgia, serif';
  swctx.textAlign = 'center';
  swctx.fillText('Merry', 128, 122);
  swctx.font = 'italic bold 32px Georgia, serif';
  swctx.fillText('Christmas', 128, 162);
  const sweaterFront = register(swC, true);

  // 19. Stacked Nordic granite/slate stone fireplace texture (albedo + bump)
  const stC = document.createElement('canvas');
  stC.width = 512;
  stC.height = 512;
  const stctx = stC.getContext('2d')!;
  const stBC = document.createElement('canvas');
  stBC.width = 512;
  stBC.height = 512;
  const sb2 = stBC.getContext('2d')!;
  const strand = seededRand(4411);

  // Deep mortar recess
  stctx.fillStyle = '#1b1e24';
  stctx.fillRect(0, 0, 512, 512);
  sb2.fillStyle = '#202020';
  sb2.fillRect(0, 0, 512, 512);

  let rowY = 0;
  while (rowY < 512) {
    const rowH = 26 + Math.floor(strand() * 34);
    let colX = -Math.floor(strand() * 40);
    while (colX < 512) {
      const stoneW = 58 + Math.floor(strand() * 94);
      const baseV = 54 + Math.floor(strand() * 48);
      const warm = Math.floor((strand() - 0.3) * 14);
      const r = Math.min(130, Math.max(36, baseV + warm));
      const g = Math.min(126, Math.max(36, baseV + Math.floor(warm * 0.6)));
      const b = Math.min(132, Math.max(40, baseV + Math.floor((strand() - 0.5) * 12)));

      const pad = 3;
      stctx.fillStyle = `rgb(${r},${g},${b})`;
      stctx.fillRect(colX + pad, rowY + pad, stoneW - pad * 2, rowH - pad * 2);

      // Subtle mineral speckle & highlight bevel on each stone face
      stctx.fillStyle = `rgba(255,245,230,${0.04 + strand() * 0.08})`;
      stctx.fillRect(colX + pad, rowY + pad, stoneW - pad * 2, 4);
      stctx.fillStyle = `rgba(0,0,0,${0.18 + strand() * 0.16})`;
      stctx.fillRect(colX + pad, rowY + rowH - pad - 4, stoneW - pad * 2, 4);
      for (let k = 0; k < 24; k++) {
        stctx.fillStyle = strand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
        stctx.fillRect(colX + pad + strand() * (stoneW - 8), rowY + pad + strand() * (rowH - 8), 3 + strand() * 8, 2 + strand() * 4);
      }

      const bv = Math.min(240, 118 + Math.floor(strand() * 105));
      sb2.fillStyle = `rgb(${bv},${bv},${bv})`;
      sb2.fillRect(colX + pad, rowY + pad, stoneW - pad * 2, rowH - pad * 2);

      colX += stoneW;
    }
    rowY += rowH;
  }
  const stoneWallAlbedo = register(stC, true, 1.5, 2.2);
  const stoneWallBump = register(stBC, false, 1.5, 2.2);

  // 20. Glowing charcoal & ember fireplace coal bed
  const emC = document.createElement('canvas');
  emC.width = 256;
  emC.height = 256;
  const emctx = emC.getContext('2d')!;
  const emrand = seededRand(9091);
  emctx.fillStyle = '#18100c';
  emctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = emrand() * 256;
    const y = emrand() * 256;
    const r = 8 + emrand() * 22;
    const eg = emctx.createRadialGradient(x, y, 1, x, y, r);
    eg.addColorStop(0, emrand() > 0.35 ? 'rgba(255,195,75,0.95)' : 'rgba(255,112,24,0.9)');
    eg.addColorStop(0.55, 'rgba(185,48,8,0.55)');
    eg.addColorStop(1, 'rgba(24,10,6,0)');
    emctx.fillStyle = eg;
    emctx.beginPath();
    emctx.arc(x, y, r, 0, Math.PI * 2);
    emctx.fill();
  }
  const emberBed = register(emC, true);

  // 21. Brushed gold cake plaque reading "Happy Birthday Mengxi"
  const mxC = document.createElement('canvas');
  mxC.width = 640;
  mxC.height = 280;
  const mxctx = mxC.getContext('2d')!;
  const mxGrad = mxctx.createLinearGradient(0, 0, 640, 280);
  mxGrad.addColorStop(0, '#f3d478');
  mxGrad.addColorStop(0.28, '#ffe9a6');
  mxGrad.addColorStop(0.54, '#cfa13c');
  mxGrad.addColorStop(0.78, '#f7dd8c');
  mxGrad.addColorStop(1, '#b88628');
  mxctx.fillStyle = mxGrad;
  mxctx.fillRect(0, 0, 640, 280);

  // Fine brushed-gold metallic grain
  const mrand = seededRand(2026);
  for (let y = 0; y < 280; y += 2) {
    mxctx.fillStyle = mrand() > 0.5 ? 'rgba(255,250,225,0.09)' : 'rgba(118,82,18,0.07)';
    mxctx.fillRect(0, y, 640, 1);
  }

  // Double engraved hairline frame inside the plaque
  mxctx.strokeStyle = 'rgba(92, 58, 12, 0.55)';
  mxctx.lineWidth = 6;
  mxctx.strokeRect(18, 18, 604, 244);
  mxctx.strokeStyle = 'rgba(255, 248, 214, 0.65)';
  mxctx.lineWidth = 2;
  mxctx.strokeRect(27, 27, 586, 226);

  // Subtle embossed text shadow + deep warm bronze lettering for high readability
  mxctx.textAlign = 'center';
  mxctx.textBaseline = 'middle';

  mxctx.font = 'italic 58px Georgia, serif';
  mxctx.fillStyle = 'rgba(255, 248, 215, 0.6)';
  mxctx.fillText('Happy Birthday', 321, 102);
  mxctx.fillStyle = '#472a08';
  mxctx.fillText('Happy Birthday', 320, 100);

  mxctx.font = 'bold 84px Georgia, serif';
  mxctx.fillStyle = 'rgba(255, 248, 215, 0.65)';
  mxctx.fillText('Mengxi', 321, 188);
  mxctx.fillStyle = '#3d2206';
  mxctx.fillText('Mengxi', 320, 186);

  const mengxiGoldSign = register(mxC, true);

  // 22. Nordic red-and-cream folk reindeer ceramic salad plate (matches reference tablescape!)
  const npC = document.createElement('canvas');
  npC.width = 512;
  npC.height = 512;
  const nctx = npC.getContext('2d')!;
  nctx.fillStyle = '#f8f2e6';
  nctx.fillRect(0, 0, 512, 512);

  // Delicate outer crimson rim ring
  nctx.strokeStyle = '#b42322';
  nctx.lineWidth = 10;
  nctx.beginPath();
  nctx.arc(256, 256, 240, 0, Math.PI * 2);
  nctx.stroke();

  nctx.lineWidth = 3;
  nctx.beginPath();
  nctx.arc(256, 256, 224, 0, Math.PI * 2);
  nctx.stroke();

  // Radiating crimson botanical sprigs, pine needles & folk stars around plate wreath
  nctx.fillStyle = '#b42322';
  nctx.strokeStyle = '#b42322';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    nctx.save();
    nctx.translate(256 + Math.cos(a) * 168, 256 + Math.sin(a) * 168);
    nctx.rotate(a + Math.PI / 2);
    if (i % 2 === 0) {
      // Pine twig motif
      nctx.lineWidth = 3.5;
      nctx.beginPath();
      nctx.moveTo(0, 26);
      nctx.lineTo(0, -24);
      nctx.stroke();
      for (let k = -16; k <= 14; k += 8) {
        nctx.beginPath();
        nctx.moveTo(0, k);
        nctx.lineTo(-14, k - 8);
        nctx.moveTo(0, k);
        nctx.lineTo(14, k - 8);
        nctx.stroke();
      }
    } else {
      // Folk berry cluster + star dots
      nctx.beginPath();
      nctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      nctx.arc(-13, 10, 4.5, 0, Math.PI * 2);
      nctx.arc(13, 10, 4.5, 0, Math.PI * 2);
      nctx.arc(0, -16, 4.5, 0, Math.PI * 2);
      nctx.fill();
    }
    nctx.restore();
  }

  // Stylized leaping Nordic crimson reindeer centerpiece
  nctx.save();
  nctx.translate(256, 262);
  nctx.fillStyle = '#b42322';
  // Body
  nctx.beginPath();
  nctx.ellipse(0, 6, 48, 20, -0.18, 0, Math.PI * 2);
  nctx.fill();
  // Neck & head
  nctx.beginPath();
  nctx.moveTo(28, -2);
  nctx.lineTo(54, -46);
  nctx.lineTo(74, -42);
  nctx.lineTo(66, -26);
  nctx.lineTo(44, 14);
  nctx.closePath();
  nctx.fill();
  // Delicate antlers
  nctx.lineWidth = 4.5;
  nctx.beginPath();
  nctx.moveTo(56, -46);
  nctx.lineTo(42, -82);
  nctx.moveTo(49, -64);
  nctx.lineTo(28, -72);
  nctx.moveTo(59, -46);
  nctx.lineTo(74, -84);
  nctx.moveTo(67, -64);
  nctx.lineTo(86, -68);
  nctx.stroke();
  // Prancing legs
  nctx.lineWidth = 6.5;
  nctx.lineCap = 'round';
  nctx.beginPath();
  nctx.moveTo(32, 16);
  nctx.lineTo(66, 54);
  nctx.moveTo(20, 20);
  nctx.lineTo(38, 66);
  nctx.moveTo(-34, 12);
  nctx.lineTo(-68, 44);
  nctx.moveTo(-26, 22);
  nctx.lineTo(-42, 68);
  nctx.stroke();
  // Little tail
  nctx.beginPath();
  nctx.arc(-50, 2, 8, 0, Math.PI * 2);
  nctx.fill();
  nctx.restore();

  const nordicPlatePattern = register(npC, true);

  return {
    woodAlbedo,
    woodRoughness,
    woodBump,
    linenAlbedo,
    linenBump,
    porcelainRim,
    sugarRoughness,
    sugarBump,
    frostGlass,
    matchboxLabel,
    doilyMap,
    contactShadow,
    glowSprite,
    smokeSprite,
    snowSprite,
    bokehSprite,
    waxSubsurface,
    gustavusCrownTop,
    gustavusSide,
    swedishFlag,
    daisyBlueSugar,
    bearStripesWall,
    gingerCreamWall,
    gingerRibbon,
    gingerSign,
    sweaterFront,
    stoneWallAlbedo,
    stoneWallBump,
    emberBed,
    mengxiGoldSign,
    nordicPlatePattern,
    dispose() {
      for (const tex of all) tex.dispose();
    },
  };
}
