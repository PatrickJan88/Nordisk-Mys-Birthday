import {
  Flame,
  PanelBottomClose,
  PanelBottomOpen,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import {
  CAKE_DESIGNS,
  CAKE_DESIGN_LIST,
  type CakeDesignId,
  type CameraPreset,
  type CandleCount,
} from '../scene/types';

interface ControlDockProps {
  litCount: number;
  totalCandles: CandleCount;
  matchLit: boolean;
  cakeDesign: CakeDesignId;
  cameraPreset: CameraPreset;
  muted: boolean;
  builderOpen: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggleMatch: () => void;
  onLightAll: () => void;
  onBlowOutAll: () => void;
  onChangeDesign: (design: CakeDesignId) => void;
  onChangeCandleCount: (count: CandleCount) => void;
  onChangeCamera: (preset: CameraPreset) => void;
  onToggleMute: () => void;
  onToggleBuilder: () => void;
}

const CANDLE_COUNTS: CandleCount[] = [1, 5, 7, 9];
const CAMERA_ITEMS: { id: CameraPreset; label: string }[] = [
  { id: 'table', label: 'Table' },
  { id: 'closeup', label: 'Close-Up' },
  { id: 'hearth', label: 'Hearth' },
  { id: 'tv', label: 'TV' },
  { id: 'window', label: 'Window' },
];

export function ControlDock({
  litCount,
  totalCandles,
  matchLit,
  cakeDesign,
  cameraPreset,
  muted,
  builderOpen,
  collapsed,
  onToggleCollapse,
  onToggleMatch,
  onLightAll,
  onBlowOutAll,
  onChangeDesign,
  onChangeCandleCount,
  onChangeCamera,
  onToggleMute,
  onToggleBuilder,
}: ControlDockProps) {
  const candleIdx = Math.max(0, CANDLE_COUNTS.indexOf(totalCandles));
  const candlePct = (candleIdx / (CANDLE_COUNTS.length - 1)) * 100;

  const cameraIdx = Math.max(
    0,
    CAMERA_ITEMS.findIndex((item) => item.id === cameraPreset)
  );
  const cameraPct = (cameraIdx / (CAMERA_ITEMS.length - 1)) * 100;

  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
      {collapsed ? (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={false}
          aria-label="Expand dock"
          title="Expand dock (H)"
          className="hud-btn hud-panel pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full text-[#f4ecdc] hover:text-[#fff6e5]"
        >
          <PanelBottomOpen className="h-4 w-4" />
        </button>
      ) : (
        <div
          className="hud-panel pointer-events-auto flex items-center gap-3.5 rounded-2xl px-4 py-2.5 transition-all duration-300"
          style={{ maxWidth: 'min(1260px, 96vw)' }}
        >
        {/* Lighting actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMatch}
            className={`hud-btn flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
              matchLit
                ? 'bg-[#f5a623] text-[#17120c] hover:bg-[#ffb73b]'
                : 'bg-[#f4ecdc]/12 text-[#f4ecdc] hover:bg-[#f4ecdc]/20'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>{matchLit ? 'Put Out Match' : 'Strike Match'}</span>
          </button>

          <button
            type="button"
            onClick={onLightAll}
            disabled={litCount === totalCandles}
            className="hud-btn rounded-xl px-2.5 py-2 text-xs font-medium text-[#f4ecdc]/90 hover:bg-[#f4ecdc]/12 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            Light All
          </button>

          <button
            type="button"
            onClick={onBlowOutAll}
            disabled={litCount === 0}
            className="hud-btn flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-[#f4ecdc]/90 hover:bg-[#f4ecdc]/12 disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Wind className="h-3.5 w-3.5" />
            <span>Blow Out</span>
          </button>
        </div>

        <span className="h-7 w-px bg-[#f5e0b8]/15 shrink-0" aria-hidden="true" />

        {/* Cake Design Switcher (4 reference-matched designs) */}
        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Cake design">
          {CAKE_DESIGN_LIST.map((id) => {
            const info = CAKE_DESIGNS[id];
            const active = cakeDesign === id;
            return (
              <button
                key={id}
                type="button"
                title={info.label}
                aria-pressed={active}
                onClick={() => onChangeDesign(id)}
                className={`hud-btn flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#f4ecdc]/18 text-[#fff6e5]'
                    : 'text-[#e2daca]/65 hover:text-[#f4ecdc] hover:bg-[#f4ecdc]/8'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/25 shrink-0"
                  style={{ backgroundColor: info.swatchHex }}
                  aria-hidden="true"
                />
                <span>{info.shortLabel}</span>
              </button>
            );
          })}
        </div>

        <span className="h-7 w-px bg-[#f5e0b8]/15 shrink-0" aria-hidden="true" />

        {/* Candle Count Slider (1 · 5 · 7 · 9) */}
        <div className="flex w-[112px] flex-col gap-1 shrink-0">
          <div className="flex items-center justify-between text-[11px] leading-none">
            <label htmlFor="candle-slider" className="text-[#e2daca]/70">
              Candles
            </label>
            <span className="tabular-nums font-semibold text-[#ffd166]">
              {totalCandles}
            </span>
          </div>
          <input
            id="candle-slider"
            type="range"
            min={0}
            max={CANDLE_COUNTS.length - 1}
            step={1}
            value={candleIdx}
            onChange={(e) => {
              const next = CANDLE_COUNTS[Number(e.target.value)] ?? 7;
              onChangeCandleCount(next);
            }}
            aria-valuetext={`${totalCandles} candles`}
            className="nordic-slider w-full"
            style={{
              background: `linear-gradient(90deg, #f5a623 0%, #f5a623 ${candlePct}%, rgba(244,236,220,0.2) ${candlePct}%, rgba(244,236,220,0.2) 100%)`,
            }}
          />
        </div>

        <span className="h-7 w-px bg-[#f5e0b8]/15 shrink-0" aria-hidden="true" />

        {/* Camera View Slider (Table · Close-Up · Hearth · TV · Window) */}
        <div className="flex w-[140px] flex-col gap-1 shrink-0">
          <div className="flex items-center justify-between text-[11px] leading-none">
            <label htmlFor="camera-slider" className="text-[#e2daca]/70">
              Camera
            </label>
            <span className="font-semibold text-[#fff5e1] whitespace-nowrap">
              {CAMERA_ITEMS[cameraIdx].label}
            </span>
          </div>
          <input
            id="camera-slider"
            type="range"
            min={0}
            max={CAMERA_ITEMS.length - 1}
            step={1}
            value={cameraIdx}
            onChange={(e) => {
              const next = CAMERA_ITEMS[Number(e.target.value)]?.id ?? 'table';
              onChangeCamera(next);
            }}
            aria-valuetext={CAMERA_ITEMS[cameraIdx].label}
            className="nordic-slider w-full"
            style={{
              background: `linear-gradient(90deg, #f5a623 0%, #f5a623 ${cameraPct}%, rgba(244,236,220,0.2) ${cameraPct}%, rgba(244,236,220,0.2) 100%)`,
            }}
          />
        </div>

        <span className="h-7 w-px bg-[#f5e0b8]/15 shrink-0" aria-hidden="true" />

        {/* Sound Toggle */}
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          aria-pressed={!muted}
          className="hud-btn flex h-8 w-8 items-center justify-center rounded-lg text-[#e2daca]/80 hover:bg-[#f4ecdc]/12 hover:text-[#fff6e5] shrink-0"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

        {/* Dock Collapse Toggle */}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={true}
          aria-label="Collapse dock"
          title="Collapse dock (H)"
          className="hud-btn flex h-8 w-8 items-center justify-center rounded-lg text-[#e2daca]/80 hover:bg-[#f4ecdc]/12 hover:text-[#fff6e5] shrink-0"
        >
          <PanelBottomClose className="h-4 w-4" />
        </button>

        {/* Builder Info Card Toggle */}
        <button
          type="button"
          onClick={onToggleBuilder}
          aria-label="Builder info"
          title="Builder info"
          aria-pressed={builderOpen}
          className={`hud-btn group relative h-8 w-8 cursor-pointer overflow-hidden rounded-full bg-[#121722] p-0 border-0 outline-none shrink-0 transition-all ${
            builderOpen ? 'ring-2 ring-[#ffd166]/85' : ''
          }`}
        >
          <img
            src="/assets/aistudio/PHOTO-2026-12-22-14-47-03_fd34f60c.jpg"
            alt="Builder avatar"
            className="h-full w-full scale-[1.03] object-cover"
          />
          <img
            src="/assets/aistudio/PHOTO-2026-12-23-07-45-21_25091cbd.jpg"
            alt=""
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 h-full w-full scale-[1.03] object-cover transition-opacity duration-200 ${
              builderOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          />
        </button>
      </div>
      )}
    </div>
  );
}
