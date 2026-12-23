import { useState } from 'react';
import { Flame, MailOpen, X } from 'lucide-react';

interface WishOverlayProps {
  visible: boolean;
  savedWish: string;
  onSaveWish: (text: string) => void;
  onOpenCard: () => void;
  onRelight: () => void;
  onClose: () => void;
}

export function WishOverlay({
  visible,
  savedWish,
  onSaveWish,
  onOpenCard,
  onRelight,
  onClose,
}: WishOverlayProps) {
  const [draft, setDraft] = useState(savedWish);
  const [sealed, setSealed] = useState(Boolean(savedWish));

  if (!visible) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSaveWish(trimmed);
    setSealed(true);
  };

  return (
    <div
      className="wish-reveal hud-panel fixed top-16 left-1/2 z-30 w-[448px] max-w-[92vw] -translate-x-1/2 rounded-2xl px-7 py-6 text-center"
      role="dialog"
      aria-label="Make a Birthday Wish"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close wish note"
        className="hud-btn absolute top-3.5 right-3.5 flex h-7 w-7 items-center justify-center rounded-lg text-[#e2daca]/60 hover:bg-[#f4ecdc]/10 hover:text-[#fff6e5]"
      >
        <X className="h-4 w-4" />
      </button>

      <h2 className="font-display text-2xl font-normal tracking-tight text-[#fff5e1]">
        God Jul &amp; Make a Wish
      </h2>
      <p className="mt-1.5 text-xs text-[#e2daca]/70">
        {sealed
          ? 'I made you a card. Open it.'
          : 'Every candle is resting in smoke on this Christmas evening.'}
      </p>

      {sealed && savedWish ? (
        <div className="mt-5">
          <p className="font-display text-lg italic text-[#ffd166]">
            “{savedWish}”
          </p>
          <p className="mt-1.5 text-[11px] text-[#e2daca]/55">
            Kept quietly for tonight
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a quiet birthday wish…"
            maxLength={90}
            className="flex-1 rounded-xl border border-[#f5e0b8]/20 bg-[#080d17]/75 px-3.5 py-2 text-xs text-[#f4ecdc] placeholder-[#e2daca]/40 focus:border-[#ffd166]/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="hud-btn rounded-xl bg-[#f5a623] px-4 py-2 text-xs font-semibold text-[#17120c] hover:bg-[#ffb73b] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Save
          </button>
        </form>
      )}

      <div className="mt-5 flex items-center justify-center gap-2.5 flex-wrap">
        <button
          type="button"
          onClick={onOpenCard}
          className={`hud-btn flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            sealed
              ? 'bg-[#f5a623] text-[#17120c] hover:bg-[#ffb73b]'
              : 'bg-[#f4ecdc]/18 text-[#fff5e1] hover:bg-[#f4ecdc]/26'
          }`}
        >
          <MailOpen className="h-3.5 w-3.5" />
          <span>Open Your Card</span>
        </button>

        <button
          type="button"
          onClick={onRelight}
          className="hud-btn flex items-center gap-1.5 rounded-xl bg-[#f4ecdc]/10 px-3.5 py-2 text-xs font-medium text-[#fff5e1] hover:bg-[#f4ecdc]/18 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Flame className="h-3.5 w-3.5 text-[#f5a623]" />
          <span>Light Again</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="hud-btn rounded-xl px-3 py-2 text-xs font-medium text-[#e2daca]/75 hover:bg-[#f4ecdc]/10 hover:text-[#fff5e1] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Keep Viewing
        </button>
      </div>
    </div>
  );
}
