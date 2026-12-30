import { useRef } from 'react';

interface TouchControlsProps {
  onMove: (x: number, y: number) => void;
  onButton: (btn: 'pass' | 'shoot' | 'lob' | 'through' | 'sprint', held: boolean) => void;
}

export function TouchControls({ onMove, onButton }: TouchControlsProps) {
  const padRef = useRef<HTMLDivElement>(null);

  const handlePadTouch = (e: React.TouchEvent) => {
    const el = padRef.current;
    if (!el || e.touches.length === 0) return;
    const rect = el.getBoundingClientRect();
    const t = e.touches[0];
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.42;
    let dx = (t.clientX - cx) / maxR;
    let dy = (t.clientY - cy) / maxR;
    const m = Math.hypot(dx, dy);
    if (m > 1) {
      dx /= m;
      dy /= m;
    }
    onMove(dx, dy);
  };

  return (
    <div className="fixed inset-x-0 bottom-14 z-20 hidden max-md:flex items-end justify-between px-4 pointer-events-none [@media(pointer:coarse)]:flex">
      {/* Virtual Analog Stick */}
      <div
        ref={padRef}
        onTouchStart={handlePadTouch}
        onTouchMove={handlePadTouch}
        onTouchEnd={() => onMove(0, 0)}
        onTouchCancel={() => onMove(0, 0)}
        className="w-28 h-28 rounded-full bg-slate-950/45 border-2 border-white/25 pointer-events-auto flex items-center justify-center touch-none"
      >
        <div className="w-11 h-11 rounded-full bg-white/25 border border-white/40" />
      </div>

      {/* Action Buttons Diamond */}
      <div className="relative w-36 h-32 pointer-events-auto touch-none">
        <button
          type="button"
          onTouchStart={() => onButton('through', true)}
          onTouchEnd={() => onButton('through', false)}
          className="absolute top-0 left-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-amber-400/80 border-2 border-white/60 text-slate-950 font-bold text-xs"
        >
          THR
        </button>
        <button
          type="button"
          onTouchStart={() => onButton('lob', true)}
          onTouchEnd={() => onButton('lob', false)}
          className="absolute top-1/2 -translate-y-1/2 left-0 w-12 h-12 rounded-full bg-sky-400/80 border-2 border-white/60 text-slate-950 font-bold text-xs"
        >
          LOB
        </button>
        <button
          type="button"
          onTouchStart={() => onButton('shoot', true)}
          onTouchEnd={() => onButton('shoot', false)}
          className="absolute top-1/2 -translate-y-1/2 right-0 w-13 h-13 rounded-full bg-red-500/85 border-2 border-white/70 text-white font-extrabold text-xs"
        >
          SHO
        </button>
        <button
          type="button"
          onTouchStart={() => onButton('pass', true)}
          onTouchEnd={() => onButton('pass', false)}
          className="absolute bottom-0 left-1/2 -translate-x-1/2 w-13 h-13 rounded-full bg-emerald-400/85 border-2 border-white/70 text-slate-950 font-extrabold text-xs"
        >
          PAS
        </button>
      </div>
    </div>
  );
}
