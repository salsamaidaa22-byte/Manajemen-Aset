import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronsRight } from 'lucide-react';

interface SlideToConfirmProps {
  label?: string;
  confirmedLabel?: string;
  onConfirm: () => void;
  disabled?: boolean;
  className?: string;
}

const CONFIRM_THRESHOLD = 0.84;

export function SlideToConfirm({
  label = 'Geser untuk konfirmasi & pilih peran',
  confirmedLabel = 'Terkonfirmasi',
  onConfirm,
  disabled = false,
  className = '',
}: SlideToConfirmProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const startOffsetRef = useRef(0);
  const maxOffsetRef = useRef(0);
  const confirmedRef = useRef(false);

  const [offsetPx, setOffsetPx] = useState(0);
  const [maxOffset, setMaxOffset] = useState(1);
  const [dragging, setDragging] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const measure = useCallback(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return 1;
    const max = Math.max(1, track.clientWidth - thumb.offsetWidth - 8);
    maxOffsetRef.current = max;
    setMaxOffset(max);
    return max;
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const triggerConfirm = useCallback(() => {
    if (confirmedRef.current) return;
    confirmedRef.current = true;
    const max = measure();
    setOffsetPx(max);
    setConfirmed(true);
    setDragging(false);
    draggingRef.current = false;
    window.setTimeout(() => {
      onConfirm();
    }, 260);
  }, [measure, onConfirm]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (disabled || confirmedRef.current) return;
    measure();
    draggingRef.current = true;
    setDragging(true);
    startXRef.current = e.clientX;
    startOffsetRef.current = offsetPx;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current || disabled || confirmedRef.current) return;
    const max = maxOffsetRef.current || 1;
    const delta = e.clientX - startXRef.current;
    const next = Math.max(0, Math.min(max, startOffsetRef.current + delta));
    setOffsetPx(next);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
    const max = maxOffsetRef.current || 1;
    const current = Math.max(0, Math.min(max, startOffsetRef.current + (e.clientX - startXRef.current)));
    if (current / max >= CONFIRM_THRESHOLD) {
      triggerConfirm();
    } else {
      setOffsetPx(0);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled || confirmedRef.current) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault();
      triggerConfirm();
    }
  }

  const progress = Math.max(0, Math.min(1, offsetPx / (maxOffset || 1)));
  const fillWidth = Math.min(100, Math.max(0, progress * 100));

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      aria-disabled={disabled}
      onKeyDown={handleKeyDown}
      className={`relative h-11 min-w-[260px] sm:min-w-[300px] rounded-full select-none touch-none overflow-hidden border border-white/90 bg-gradient-to-b from-indigo-100/80 via-white/75 to-indigo-50/90 backdrop-blur-xl shadow-[inset_0_2px_6px_rgba(49,46,129,0.14),0_6px_18px_-8px_rgba(55,48,163,0.32)] focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
        disabled ? 'opacity-50 cursor-not-allowed' : ''
      } ${className}`}
    >
      {/* Dynamic liquid fill */}
      <div
        className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#312E81] via-[#3730A3] to-[#2563EB] ${
          dragging ? '' : 'transition-[width] duration-300 ease-out'
        }`}
        style={{
          width: confirmed ? '100%' : `calc(${fillWidth}% + 42px)`,
          opacity: confirmed ? 1 : Math.max(0.14, progress * 0.95),
        }}
      />

      {/* Specular top gloss */}
      <div className="pointer-events-none absolute inset-x-3 top-0.5 h-3 rounded-full bg-gradient-to-b from-white/70 to-transparent" />

      {/* Track label */}
      <div
        className={`pointer-events-none absolute inset-0 flex items-center justify-center pl-10 pr-4 text-[11px] font-semibold tracking-wide transition-opacity duration-200 ${
          confirmed ? 'text-white opacity-100' : 'text-indigo-900/80'
        }`}
        style={confirmed ? undefined : { opacity: Math.max(0, 1 - progress * 1.45) }}
      >
        <span className="truncate">{confirmed ? confirmedLabel : label}</span>
      </div>

      {/* Draggable glossy thumb */}
      <div
        ref={thumbRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative z-10 m-1 flex h-9 w-9 items-center justify-center rounded-full border border-white/95 text-white cursor-grab active:cursor-grabbing ${
          confirmed
            ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.65)]'
            : 'bg-gradient-to-br from-[#4F46E5] via-[#3730A3] to-[#2563EB] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.65),0_6px_14px_-4px_rgba(49,46,129,0.58)]'
        } ${dragging ? 'scale-105' : 'transition-transform duration-300 ease-out hover:scale-105'}`}
        style={{
          transform: `translate3d(${offsetPx}px, 0, 0)`,
        }}
      >
        {confirmed ? (
          <Check className="h-4 w-4 stroke-[2.6]" />
        ) : (
          <ChevronsRight className={`h-4 w-4 ${progress < 0.05 ? 'animate-pulse' : ''}`} />
        )}
      </div>
    </div>
  );
}
