import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Flame, PenLine } from 'lucide-react';
import botanicalCardImg from '../assets/images/birthmas_card_botanicals_1798026179393.jpg';

export type CardStyleId = 'style1' | 'style2' | 'style3';

const CARD_STYLES: { id: CardStyleId; label: string; src: string }[] = [
  { id: 'style1', label: 'Style 1', src: botanicalCardImg },
  { id: 'style2', label: 'Style 2', src: '/assets/card_style2_cat.jpg' },
  { id: 'style3', label: 'Style 3', src: '/assets/card_style3_choir.jpg' },
];

interface FoilCardOverlayProps {
  visible: boolean;
  initialMessage: string;
  onUpdateMessage: (msg: string) => void;
  onClose: () => void;
  onRelight: () => void;
}

interface ProcessedCardAssets {
  frontArt: string;
  paperGrain: string;
  bottomFloral: string;
  foilMask: string;
  backSprig: string;
}

/**
 * Automatically trims the faint linen border surrounding the generated cotton-paper card,
 * slices matched textures for the inside spread & back cover, and extracts a per-pixel
 * alpha mask of the gold-foil botanical leaves so real-time light sweeps strictly over gold.
 */
function processBotanicalCard(img: HTMLImageElement): ProcessedCardAssets {
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const src = document.createElement('canvas');
  src.width = w;
  src.height = h;
  const sctx = src.getContext('2d')!;
  sctx.drawImage(img, 0, 0);
  const data = sctx.getImageData(0, 0, w, h).data;

  const isBrightPaper = (x: number, y: number): boolean => {
    const i = (y * w + x) * 4;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    return lum > 236 && Math.abs(r - g) < 16 && r - b < 32;
  };

  // Detect exact card inner cream rectangle at 22% height and 50% width
  const sampleY = Math.floor(h * 0.22);
  let left = Math.floor(w * 0.09);
  let right = Math.floor(w * 0.91);
  for (let x = 0; x < Math.floor(w * 0.25); x++) {
    if (isBrightPaper(x, sampleY)) {
      left = x + 6;
      break;
    }
  }
  for (let x = w - 1; x > Math.floor(w * 0.75); x--) {
    if (isBrightPaper(x, sampleY)) {
      right = x - 6;
      break;
    }
  }

  const sampleX = Math.floor(w * 0.5);
  let top = Math.floor(h * 0.07);
  let bottom = Math.floor(h * 0.92);
  for (let y = 0; y < Math.floor(h * 0.2); y++) {
    if (isBrightPaper(sampleX, y)) {
      top = y + 6;
      break;
    }
  }
  for (let y = h - 1; y > Math.floor(h * 0.8); y--) {
    // Bottom edge has flowers, so check luminance drop relative to card's right/left cream or linen
    const i = (y * w + sampleX) * 4;
    const iEdge = (y * w + Math.floor(w * 0.14)) * 4;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const edgeLum = 0.299 * data[iEdge] + 0.587 * data[iEdge + 1] + 0.114 * data[iEdge + 2];
    // Linen shadow sits just below card edge around y ~ 0.928
    if (y < Math.floor(h * 0.945) && (lum > 235 || edgeLum > 226)) {
      bottom = y - 6;
      break;
    }
  }

  const cw = Math.max(100, right - left);
  const ch = Math.max(100, bottom - top);

  // 1. Clean full-bleed front cover art
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = cw;
  frontCanvas.height = ch;
  const fctx = frontCanvas.getContext('2d')!;
  fctx.drawImage(src, left, top, cw, ch, 0, 0, cw, ch);

  // 2. Clean cotton paper grain slice (top blank portion stretched gently)
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = cw;
  grainCanvas.height = ch;
  const gctx = grainCanvas.getContext('2d')!;
  const cleanH = Math.floor(ch * 0.42);
  gctx.drawImage(frontCanvas, 0, 0, cw, cleanH, 0, 0, cw, cleanH);
  gctx.save();
  gctx.translate(0, cleanH * 2);
  gctx.scale(1, -1);
  gctx.drawImage(frontCanvas, 0, 0, cw, cleanH, 0, 0, cw, cleanH);
  gctx.restore();
  gctx.drawImage(frontCanvas, 0, Math.floor(cleanH * 0.15), cw, Math.floor(ch * 0.25), 0, cleanH * 2 - 4, cw, ch - cleanH * 2 + 4);

  // 3. Bottom floral meadow band (softly feathered into cream top for inside pages)
  const bandCanvas = document.createElement('canvas');
  const bandY = Math.floor(ch * 0.46);
  const bandH = ch - bandY;
  bandCanvas.width = cw;
  bandCanvas.height = bandH;
  const bctx = bandCanvas.getContext('2d')!;
  bctx.drawImage(frontCanvas, 0, bandY, cw, bandH, 0, 0, cw, bandH);
  const fadeMask = bctx.createLinearGradient(0, 0, 0, bandH * 0.28);
  fadeMask.addColorStop(0, 'rgba(245, 239, 226, 1)');
  fadeMask.addColorStop(1, 'rgba(245, 239, 226, 0)');
  bctx.fillStyle = fadeMask;
  bctx.fillRect(0, 0, cw, bandH * 0.28);

  // 4. Per-pixel metallic gold-foil botanical mask (only warm golden-ochre leaves & twigs!)
  const foilCanvas = document.createElement('canvas');
  foilCanvas.width = cw;
  foilCanvas.height = ch;
  const flctx = foilCanvas.getContext('2d')!;
  const frontPx = fctx.getImageData(0, 0, cw, ch);
  const foilImg = flctx.createImageData(cw, ch);
  const fd = frontPx.data;
  const od = foilImg.data;
  for (let y = Math.floor(ch * 0.42); y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y * cw + x) * 4;
      const r = fd[i];
      const g = fd[i + 1];
      const b = fd[i + 2];
      // Metallic gold signature: R > G > B, strong warmth, not pale daffodil cream
      const warmth = r - b;
      const rgDiff = r - g;
      const isGold =
        r > 135 &&
        r < 240 &&
        g > 100 &&
        b < 155 &&
        warmth > 58 &&
        rgDiff > 10 &&
        rgDiff < 56 &&
        g > b + 28;
      if (isGold) {
        od[i] = 255;
        od[i + 1] = 255;
        od[i + 2] = 255;
        od[i + 3] = Math.min(255, Math.floor((warmth - 50) * 4.2));
      }
    }
  }
  flctx.putImageData(foilImg, 0, 0);

  // 5. Small golden botanical sprig extracted from right edge for the back cover mark
  const sprigCanvas = document.createElement('canvas');
  const sx = Math.floor(cw * 0.78);
  const sy = Math.floor(ch * 0.72);
  const sw = Math.floor(cw * 0.2);
  const sh = Math.floor(ch * 0.25);
  sprigCanvas.width = sw;
  sprigCanvas.height = sh;
  const spctx = sprigCanvas.getContext('2d')!;
  spctx.drawImage(frontCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
  // Soft radial fade around sprig edges so it sits delicately on cream cotton back
  spctx.globalCompositeOperation = 'destination-in';
  const sg = spctx.createRadialGradient(sw * 0.5, sh * 0.5, sw * 0.14, sw * 0.5, sh * 0.5, sw * 0.54);
  sg.addColorStop(0, 'rgba(0,0,0,1)');
  sg.addColorStop(0.75, 'rgba(0,0,0,0.9)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  spctx.fillStyle = sg;
  spctx.fillRect(0, 0, sw, sh);

  return {
    frontArt: frontCanvas.toDataURL('image/jpeg', 0.92),
    paperGrain: grainCanvas.toDataURL('image/jpeg', 0.9),
    bottomFloral: bandCanvas.toDataURL('image/jpeg', 0.9),
    foilMask: foilCanvas.toDataURL('image/png'),
    backSprig: sprigCanvas.toDataURL('image/png'),
  };
}

/**
 * Processes edge-to-edge Bubbbly Foil Studio artworks (Style 2 & Style 3) without cropping
 * margins, extracting a full-frame gold-foil shimmer mask plus matching textured cotton paper
 * and delicate double gold frame for the inside spread & back cover.
 */
function processFoilStudioFrontArt(
  img: HTMLImageElement,
  styleId: 'style2' | 'style3'
): ProcessedCardAssets {
  const cw = img.naturalWidth;
  const ch = img.naturalHeight;

  // 1. Full-bleed uncropped front cover art
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = cw;
  frontCanvas.height = ch;
  const fctx = frontCanvas.getContext('2d')!;
  fctx.drawImage(img, 0, 0, cw, ch);

  // 2. Full-height metallic gold-foil mask (double border, stars, halos, boots, candle flames)
  const foilCanvas = document.createElement('canvas');
  foilCanvas.width = cw;
  foilCanvas.height = ch;
  const flctx = foilCanvas.getContext('2d')!;
  const frontPx = fctx.getImageData(0, 0, cw, ch);
  const foilImg = flctx.createImageData(cw, ch);
  const fd = frontPx.data;
  const od = foilImg.data;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y * cw + x) * 4;
      const r = fd[i];
      const g = fd[i + 1];
      const b = fd[i + 2];
      const warmth = r - b;
      const rgDiff = r - g;
      const isGold =
        r > 142 &&
        g > 102 &&
        b < 165 &&
        warmth > 54 &&
        rgDiff >= 4 &&
        rgDiff < 62 &&
        g > b + 24;
      if (isGold) {
        od[i] = 255;
        od[i + 1] = 255;
        od[i + 2] = 255;
        od[i + 3] = Math.min(255, Math.floor((warmth - 46) * 4.1));
      }
    }
  }
  flctx.putImageData(foilImg, 0, 0);

  // 3. Textured warm white cotton stock (#f5f4f1) with subtle double gold hairline frame for inside pages
  const grainCanvas = document.createElement('canvas');
  grainCanvas.width = cw;
  grainCanvas.height = ch;
  const gctx = grainCanvas.getContext('2d')!;
  gctx.fillStyle = '#f5f4f1';
  gctx.fillRect(0, 0, cw, ch);

  const gImg = gctx.getImageData(0, 0, cw, ch);
  const gd = gImg.data;
  for (let p = 0; p < gd.length; p += 4) {
    const idx = p >> 2;
    const hVal = Math.sin(idx * 12.9898 + (idx % cw) * 78.233) * 43758.5453;
    const n = (hVal - Math.floor(hVal) - 0.5) * 9;
    gd[p] = Math.max(0, Math.min(255, 245 + n));
    gd[p + 1] = Math.max(0, Math.min(255, 244 + n));
    gd[p + 2] = Math.max(0, Math.min(255, 241 + n));
  }
  gctx.putImageData(gImg, 0, 0);

  // Delicate double gold border matching Bubbbly Foil Studio cards
  const outerInset = Math.round(cw * 0.044);
  const innerInset = Math.round(cw * 0.06);
  gctx.strokeStyle = 'rgba(218, 174, 82, 0.55)';
  gctx.lineWidth = Math.max(2, Math.round(cw * 0.0032));
  gctx.strokeRect(outerInset, outerInset, cw - outerInset * 2, ch - outerInset * 2);
  gctx.strokeStyle = 'rgba(218, 174, 82, 0.36)';
  gctx.lineWidth = Math.max(1.5, Math.round(cw * 0.002));
  gctx.strokeRect(innerInset, innerInset, cw - innerInset * 2, ch - innerInset * 2);

  // 4. Back cover gold star emblem (cropped from top-center star for Style 3, drawn gold star for Style 2)
  const sprigCanvas = document.createElement('canvas');
  const sw = 180;
  const sh = 180;
  sprigCanvas.width = sw;
  sprigCanvas.height = sh;
  const spctx = sprigCanvas.getContext('2d')!;
  if (styleId === 'style3') {
    const sx = Math.floor(cw * 0.35);
    const sy = Math.floor(ch * 0.07);
    const sSize = Math.floor(cw * 0.3);
    spctx.drawImage(frontCanvas, sx, sy, sSize, sSize, 0, 0, sw, sh);
    spctx.globalCompositeOperation = 'destination-in';
    const sg = spctx.createRadialGradient(sw * 0.5, sh * 0.5, sw * 0.12, sw * 0.5, sh * 0.5, sw * 0.48);
    sg.addColorStop(0, 'rgba(0,0,0,1)');
    sg.addColorStop(0.7, 'rgba(0,0,0,0.88)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    spctx.fillStyle = sg;
    spctx.fillRect(0, 0, sw, sh);
  } else {
    spctx.translate(sw * 0.5, sh * 0.5);
    const grad = spctx.createLinearGradient(-44, -54, 44, 54);
    grad.addColorStop(0, '#c89228');
    grad.addColorStop(0.5, '#f2cf6c');
    grad.addColorStop(1, '#b67d1b');
    spctx.fillStyle = grad;
    spctx.beginPath();
    const pts = 8;
    for (let i = 0; i < pts * 2; i++) {
      const ang = (i * Math.PI) / pts - Math.PI / 2;
      const rad = i % 2 === 0 ? (i % 4 === 0 ? 52 : 34) : 10;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad * (i % 4 === 0 ? 1.18 : 1);
      if (i === 0) spctx.moveTo(px, py);
      else spctx.lineTo(px, py);
    }
    spctx.closePath();
    spctx.fill();
  }

  return {
    frontArt: frontCanvas.toDataURL('image/jpeg', 0.94),
    paperGrain: grainCanvas.toDataURL('image/jpeg', 0.92),
    bottomFloral: '',
    foilMask: foilCanvas.toDataURL('image/png'),
    backSprig: sprigCanvas.toDataURL('image/png'),
  };
}

const DEFAULT_BIRTHMAS_LETTER = `I checked twice.
You are still absolutely cute!

Happy Birthmas, Mengxi.`;

export function FoilCardOverlay({
  visible,
  initialMessage,
  onUpdateMessage,
  onClose,
  onRelight,
}: FoilCardOverlayProps) {
  const [cardStyle, setCardStyle] = useState<CardStyleId>('style1');
  const [assetsByStyle, setAssetsByStyle] = useState<Partial<Record<CardStyleId, ProcessedCardAssets>>>({});
  const assets = assetsByStyle[cardStyle] ?? assetsByStyle.style1 ?? null;
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [letter, setLetter] = useState(() =>
    initialMessage.trim() ? initialMessage : DEFAULT_BIRTHMAS_LETTER
  );

  // Smooth interactive 3D tilt & 360-degree drag rotation
  const [yaw, setYaw] = useState(0); // horizontal spin (-180..180 deg)
  const [tilt, setTilt] = useState({ x: 0, y: 0 }); // subtle pointer parallax tilt
  const [dragging, setDragging] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const wasVisibleRef = useRef(false);
  const dragRef = useRef<{ active: boolean; startX: number; startYaw: number; moved: number }>({
    active: false,
    startX: 0,
    startYaw: 0,
    moved: 0,
  });

  // Reset card pose and load saved letter ONLY when the card first opens (not while typing!)
  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      setCardStyle('style1');
      setIsOpen(false);
      setYaw(0);
      setTilt({ x: 0, y: 0 });
      setEditing(false);
      setHasInteracted(false);
      setLetter(initialMessage.trim() ? initialMessage : DEFAULT_BIRTHMAS_LETTER);
    }
    wasVisibleRef.current = visible;
  }, [visible, initialMessage]);

  // Process all three Foil Studio cards once on mount
  useEffect(() => {
    let cancelled = false;
    CARD_STYLES.forEach(({ id, src }) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!cancelled) {
          const processed =
            id === 'style1'
              ? processBotanicalCard(img)
              : processFoilStudioFrontArt(img, id);
          setAssetsByStyle((prev) => ({ ...prev, [id]: processed }));
        }
      };
      img.src = src;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keyboard shortcuts matching Foil Studio (O / Space / Enter toggles open, Esc exits)
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'o' || e.key === 'O' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        setHasInteracted(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  const normalizedBackFacing = useMemo(() => {
    const wrapped = (((yaw % 360) + 540) % 360) - 180;
    return Math.abs(wrapped) > 90;
  }, [yaw]);

  // Dynamic foil gradient position driven by pointer tilt + yaw rotation
  const foilAngle = useMemo(() => 118 + tilt.y * 2.1 + yaw * 0.35, [tilt.y, yaw]);
  const foilPosX = useMemo(() => 50 + tilt.y * 3.8 + (yaw % 60) * 0.55, [tilt.y, yaw]);
  const foilPosY = useMemo(() => 48 - tilt.x * 3.2, [tilt.x]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      dragRef.current.moved = Math.max(dragRef.current.moved, Math.abs(dx));
      const nextYaw = dragRef.current.startYaw + dx * 0.52;
      setYaw(nextYaw);
      setHasInteracted(true);
      return;
    }
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({ x: -ny * 9.5, y: nx * 12.5 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, textarea, a')) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startYaw: yaw,
      moved: 0,
    };
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const moved = dragRef.current.moved;
    dragRef.current.active = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }

    if (moved < 7) {
      // Quick tap opens/closes the folded card (or flips from back to front first)
      if (normalizedBackFacing && !isOpen) {
        setYaw(0);
      } else {
        setIsOpen((prev) => !prev);
      }
      setHasInteracted(true);
    } else if (!isOpen) {
      // Snap gently toward clean front or back face after drag release
      const wrapped = (((yaw % 360) + 540) % 360) - 180;
      if (Math.abs(wrapped) < 28) setYaw(0);
      else if (Math.abs(wrapped) > 152) setYaw(wrapped >= 0 ? 180 : -180);
    }
  };

  const handlePointerLeave = () => {
    if (!dragRef.current.active) {
      setTilt({ x: 0, y: 0 });
    }
  };

  if (!visible) return null;

  // Card dimensions matching reference ratio 931:1280 (approx 3:4.12)
  const cardW = 368;
  const cardH = 506;
  const shiftX = isOpen ? cardW * 0.5 : 0;

  return (
    <div
      ref={stageRef}
      role="dialog"
      aria-label="Happy Birthmas Foil Card"
      className={`foil-stage fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-transparent text-[#fff5e2] ${
        dragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    >
      {/* Subtle translucent evening vignette so the candlelit room remains clearly visible behind the floating card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(8, 12, 22, 0.22) 0%, rgba(8, 12, 22, 0.44) 56%, rgba(6, 9, 18, 0.62) 100%)',
        }}
      />

      {/* Quiet top-left attribution header harmonized with the evening room */}
      <div className="pointer-events-none fixed top-6 left-7 z-10 flex flex-col">
        <span className="font-display text-2xl font-normal tracking-tight text-[#fff5e2] whitespace-nowrap">
          Happy Birthmas
        </span>
      </div>

      {/* Top-center Style 1 / Style 2 / Style 3 switcher */}
      <div
        role="group"
        aria-label="Card style"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        className="hud-panel fixed top-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full p-1"
      >
        {CARD_STYLES.map((st) => {
          const selected = cardStyle === st.id;
          return (
            <button
              key={st.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setCardStyle(st.id)}
              className={`flex h-7 items-center rounded-full px-3.5 text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                selected
                  ? 'bg-[#fff5e2] text-[#17120c]'
                  : 'text-[#e8dfd0]/80 hover:bg-[#fff5e2]/10 hover:text-[#fff5e2]'
              }`}
            >
              <span>{st.label}</span>
            </button>
          );
        })}
      </div>

      {/* Top-right quiet Back to Cake button */}
      <button
        type="button"
        onClick={onClose}
        className="hud-panel fixed top-6 right-7 z-20 flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium text-[#fff5e2] transition hover:bg-[#1a2438]/95 cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Cake</span>
      </button>

      {/* 3D Interactive Folded Greeting Card Stage */}
      <div className="foil-perspective foil-card-enter relative flex flex-1 w-full items-center justify-center pb-14 pt-10">
        {/* Soft dynamic shadow beneath card floating over the dining table */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-full transition-all duration-700 ease-out"
          style={{
            width: isOpen ? cardW * 1.92 : cardW * 0.96,
            height: 46,
            transform: `translateY(${cardH * 0.54 + 16}px) translateX(${
              tilt.y * 1.2
            }px)`,
            background:
              'radial-gradient(ellipse at center, rgba(4, 6, 12, 0.42) 0%, rgba(4, 6, 12, 0.16) 52%, rgba(4, 6, 12, 0) 76%)',
            filter: 'blur(10px)',
          }}
        />

        {/* Whole card assembly positioned smoothly with tilt + horizontal yaw + open centering */}
        <div
          className="foil-preserve-3d relative"
          style={{
            width: cardW,
            height: cardH,
            transform: `translateX(${shiftX}px) rotateX(${tilt.x}deg) rotateY(${yaw + tilt.y}deg)`,
            transition: dragging
              ? 'none'
              : 'transform 680ms cubic-bezier(0.2, 0.85, 0.25, 1)',
          }}
        >
          {/* BACK HALF (Inside Right Page + Outer Back Cover) */}
          <div
            className="foil-preserve-3d absolute inset-0 rounded-[4px]"
            style={{ transform: 'translateZ(-1.5px)' }}
          >
            {/* Inside Right Page (Handwritten Caveat Letter + subtle watercolor border) */}
            <div
              className="foil-backface-hidden absolute inset-0 overflow-hidden rounded-r-[4px] border border-[#e3d9c6]/80 bg-[#f4ece0]"
              style={{
                backgroundImage: assets ? `url(${assets.paperGrain})` : undefined,
                backgroundSize: 'cover',
                boxShadow:
                  'inset 14px 0 26px -14px rgba(84, 62, 32, 0.18), 0 18px 42px rgba(32, 24, 14, 0.12)',
              }}
            >
              {assets?.bottomFloral && (
                <img
                  src={assets.bottomFloral}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] w-full object-cover opacity-90"
                />
              )}

              {/* Subtle center crease shade */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-10"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(64,46,24,0.11) 0%, rgba(64,46,24,0) 100%)',
                }}
              />

              {/* Handwritten personal letter kept unchanged across styles */}
              <div
                className={`relative z-10 flex flex-col items-center justify-center px-9 text-center ${
                  assets?.bottomFloral ? 'h-[56%] pt-6' : 'h-full py-12'
                }`}
              >
                <p className="font-hand whitespace-pre-line text-[26px] leading-[1.26] text-[#2a2117] break-words">
                  {letter}
                </p>
              </div>
            </div>

            {/* Outer Back Cover (Cream cotton paper + tiny centered gold sprig) */}
            <div
              className="foil-backface-hidden absolute inset-0 flex flex-col items-center justify-between overflow-hidden rounded-l-[4px] border border-[#e3d9c6]/80 bg-[#f4ece0] py-12"
              style={{
                transform: 'rotateY(180deg)',
                backgroundImage: assets ? `url(${assets.paperGrain})` : undefined,
                backgroundSize: 'cover',
                boxShadow: '0 22px 50px rgba(32, 24, 14, 0.14)',
              }}
            >
              <div className="mt-8 text-center">
                <p className="font-display text-xs tracking-[0.18em] text-[#8d7652]/70 uppercase">
                  Christmas Evening
                </p>
              </div>

              <div className="flex flex-col items-center gap-3 pb-4">
                {assets && (
                  <img
                    src={assets.backSprig}
                    alt=""
                    draggable={false}
                    className="h-20 w-auto opacity-95"
                  />
                )}
                <p className="text-[11px] tracking-[0.06em] text-[#7c6644]/75">
                  Nordic Eve · For Mengxi
                </p>
              </div>
            </div>
          </div>

          {/* CARDSTOCK THICKNESS EDGE (visible on right side when closed or spinning) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 h-full w-[4px] bg-[#dfd4be]"
            style={{
              transform: 'rotateY(90deg) translateZ(2px)',
              transformOrigin: 'right center',
            }}
          />

          {/* FRONT HINGED COVER LEAF (Swings open left around spine crease x = 0) */}
          <div
            className="foil-preserve-3d absolute inset-0"
            style={{
              transformOrigin: 'left center',
              transform: `translateZ(1.5px) rotateY(${isOpen ? -172 : 0}deg)`,
              transition: 'transform 960ms cubic-bezier(0.22, 0.88, 0.28, 1)',
            }}
          >
            {/* OUTER FRONT COVER — Cream cotton paper, Foil Studio art, gold-foil shimmer & "Happy Birthmas" */}
            <div
              className="foil-backface-hidden absolute inset-0 overflow-hidden rounded-r-[4px] border border-[#e3d9c6]/85 bg-[#f5efe2]"
              style={{
                boxShadow: isOpen
                  ? 'none'
                  : '0 24px 60px rgba(28, 22, 12, 0.16), 0 4px 12px rgba(28, 22, 12, 0.08)',
              }}
            >
              {assets && (
                <img
                  src={assets.frontArt}
                  alt={
                    cardStyle === 'style2'
                      ? 'Watercolor Christmas cat and gold-foil leaves on cream paper'
                      : cardStyle === 'style3'
                        ? 'Three watercolor children singing Christmas carols with gold-foil stars on cream paper'
                        : 'Watercolor flowers and gold-foil leaves on cream paper'
                  }
                  draggable={false}
                  className="pointer-events-none h-full w-full object-cover"
                />
              )}

              {/* Real-time animated metallic gold foil glint masked strictly onto gold-foil motifs */}
              {assets && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    WebkitMaskImage: `url(${assets.foilMask})`,
                    maskImage: `url(${assets.foilMask})`,
                    WebkitMaskSize: '100% 100%',
                    maskSize: '100% 100%',
                    mixBlendMode: 'screen',
                    opacity: 0.72,
                    background: `linear-gradient(${foilAngle}deg,
                      rgba(255,220,120,0) ${foilPosX - 28}%,
                      rgba(255,244,196,0.92) ${foilPosX - 4}%,
                      rgba(255,252,232,1) ${foilPosX + 2}%,
                      rgba(255,212,102,0.55) ${foilPosX + 12}%,
                      rgba(255,220,120,0) ${foilPosX + 34}%)`,
                  }}
                />
              )}

              {/* Embossed metallic Gold-Foil Cover Lettering for Style 1 default */}
              {cardStyle === 'style1' && (
                <div className="pointer-events-none absolute inset-x-0 top-[9.5%] flex flex-col items-center justify-center px-6 text-center">
                  <h2
                    className="relative font-medium tracking-[-0.028em] leading-[1.06]"
                    style={{
                      fontSize: 54,
                      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 block select-none"
                      style={{
                        color: 'transparent',
                        WebkitTextStroke: '1px rgba(132, 92, 24, 0.22)',
                        textShadow:
                          '-0.8px -0.8px 0.8px rgba(112, 74, 16, 0.34), 1.1px 1.2px 1px rgba(255, 250, 234, 0.92)',
                      }}
                    >
                      Happy
                      <br />
                      Birthmas
                    </span>

                    <span
                      className="relative block bg-clip-text text-transparent"
                      style={{
                        backgroundImage: `linear-gradient(${foilAngle}deg,
                          #9b6b19 0%,
                          #d49f3a ${Math.max(12, foilPosX - 30)}%,
                          #f6d479 ${Math.max(24, foilPosX - 12)}%,
                          #fff3be ${foilPosX}%,
                          #e3b149 ${Math.min(82, foilPosX + 14)}%,
                          #b47d22 ${Math.min(95, foilPosX + 34)}%,
                          #d9a844 100%)`,
                        backgroundSize: '180% 180%',
                        backgroundPosition: `${foilPosX}% ${foilPosY}%`,
                      }}
                    >
                      Happy
                      <br />
                      Birthmas
                    </span>
                  </h2>
                </div>
              )}

              {/* Subtle realistic light wash across the paper tooth */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background: `radial-gradient(circle at ${foilPosX}% ${foilPosY}%, rgba(255,250,235,0.16) 0%, rgba(255,250,235,0) 48%, rgba(46,34,18,0.06) 100%)`,
                }}
              />
            </div>

            {/* INSIDE LEFT PAGE */}
            <div
              className="foil-backface-hidden absolute inset-0 overflow-hidden rounded-l-[4px] border border-[#e3d9c6]/80 bg-[#f4ece0]"
              style={{
                transform: 'rotateY(180deg)',
                backgroundImage: assets ? `url(${assets.paperGrain})` : undefined,
                backgroundSize: 'cover',
                boxShadow:
                  'inset -14px 0 26px -14px rgba(84, 62, 32, 0.16), 0 18px 42px rgba(32, 24, 14, 0.12)',
              }}
            >
              {assets?.bottomFloral && (
                <img
                  src={assets.bottomFloral}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] w-full object-cover opacity-90"
                  style={{ transform: 'scaleX(-1)' }}
                />
              )}

              {/* Subtle center crease shade */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-10"
                style={{
                  background:
                    'linear-gradient(270deg, rgba(64,46,24,0.12) 0%, rgba(64,46,24,0) 100%)',
                }}
              />

              {/* Subtle quiet greeting watermark on left page */}
              <div
                className={`flex flex-col items-center justify-center px-10 text-center ${
                  assets?.bottomFloral ? 'h-[52%]' : 'h-full'
                }`}
              >
                <p className="font-hand text-2xl text-[#6e5c42]/65">
                  God Jul &amp; Grattis
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Inline Edit Note drawer (appears neatly above dock when Editing) */}
        {editing && (
          <div
            className="fixed bottom-24 left-1/2 z-30 w-[368px] max-w-[90vw] -translate-x-1/2 rounded-2xl border border-[#1a1815]/10 bg-white/95 p-4 shadow-xl"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            <label
              htmlFor="foil-card-letter"
              className="block text-xs font-medium text-[#1a1815]/70"
            >
              Message inside the card
            </label>
            <textarea
              id="foil-card-letter"
              rows={4}
              maxLength={240}
              value={letter}
              onChange={(e) => {
                setLetter(e.target.value);
                onUpdateMessage(e.target.value);
              }}
              className="mt-2 w-full resize-none select-text rounded-xl border border-[#1a1815]/12 bg-[#fbfaf6] px-3 py-2 font-hand text-xl leading-snug text-[#1a1815] focus:border-[#c99634] focus:outline-none"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setIsOpen(true);
                }}
                className="rounded-full bg-[#151518] px-4 py-1.5 text-xs font-medium text-white transition hover:bg-[#2c2c32] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Subtle interaction hint echoing Foil Studio */}
      {!editing && (
        <p
          aria-hidden="true"
          className={`pointer-events-none fixed bottom-[86px] left-1/2 z-10 -translate-x-1/2 text-[12.5px] tracking-[0.01em] text-[#fff5e2]/80 transition-opacity duration-500 whitespace-nowrap ${
            hasInteracted && isOpen ? 'opacity-0' : 'opacity-100'
          }`}
        >
          {normalizedBackFacing && !isOpen
            ? 'Drag to turn back to the front'
            : 'Tap the card to open it · drag to turn it round'}
        </p>
      )}

      {/* Minimal Floating Pill Dock harmonized over the evening room */}
      <nav
        aria-label="Card controls"
        className="fixed bottom-6 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#f5e0b8]/22 bg-[#fffdf8]/95 p-1.5 shadow-[0_14px_38px_-10px_rgba(4,8,16,0.55)] whitespace-nowrap"
      >
        <button
          type="button"
          onClick={() => {
            setIsOpen((prev) => !prev);
            setHasInteracted(true);
          }}
          aria-pressed={isOpen}
          className={`flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-medium transition cursor-pointer ${
            isOpen
              ? 'bg-[#151518] text-white'
              : 'text-[#151518] hover:bg-[#151518]/6'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>{isOpen ? 'Close' : 'Open'}</span>
        </button>

        <span aria-hidden="true" className="h-5 w-px bg-[#151518]/10 mx-0.5" />

        <button
          type="button"
          onClick={() => {
            setEditing((prev) => !prev);
            if (!isOpen) setIsOpen(true);
          }}
          className={`flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition cursor-pointer ${
            editing
              ? 'bg-[#151518]/10 text-[#151518]'
              : 'text-[#151518]/75 hover:bg-[#151518]/6 hover:text-[#151518]'
          }`}
        >
          <PenLine className="h-3.5 w-3.5" />
          <span>Edit Note</span>
        </button>

        <span aria-hidden="true" className="h-5 w-px bg-[#151518]/10 mx-0.5" />

        <button
          type="button"
          onClick={onRelight}
          className="flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[#151518]/75 transition hover:bg-[#151518]/6 hover:text-[#151518] cursor-pointer"
        >
          <Flame className="h-3.5 w-3.5 text-[#d98a1c]" />
          <span>Light Again</span>
        </button>
      </nav>
    </div>
  );
}
