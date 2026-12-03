import React from 'react';

interface TitleOverlayProps {
  hasSavedGame: boolean;
  onStartNew: () => void;
  onLoadSaved: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  hasSavedGame,
  onStartNew,
  onLoadSaved,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-14 bg-gradient-to-r from-[#080b10]/90 via-[#080b10]/50 to-transparent pointer-events-none">
      <div />

      <div className="max-w-xl pointer-events-auto">
        {/* Bespoke inline SVG Title Emblem */}
        <div className="mb-5 flex items-center gap-4">
          <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
            <circle cx="32" cy="32" r="29" fill="#0f151f" stroke="#eab308" strokeWidth="2.5" />
            <circle cx="32" cy="32" r="6" fill="#eab308" />
            <path d="M32 23 L22 9 A24 24 0 0 1 42 9 Z" fill="#eab308" />
            <path d="M24.2 36.5 L7.5 39.5 A24 24 0 0 0 18 53 Z" fill="#eab308" />
            <path d="M39.8 36.5 L46 53 A24 24 0 0 0 56.5 39.5 Z" fill="#eab308" />
          </svg>
          <div>
            <h1 className="font-display text-4xl md:text-5xl font-bold tracking-tight text-slate-100 leading-none">
              Nuclear Reactor Tycoon
            </h1>
            <p className="mt-1.5 text-sm font-mono-tabular text-amber-400 tracking-wide">
              Ultimate 3D Edition · Kraftwerks- &amp; Krisensimulation
            </p>
          </div>
        </div>

        <p className="text-sm md:text-base text-slate-300 leading-relaxed max-w-lg mb-7">
          Bewege dich frei in der Ich-Perspektive durch Kontrollzentrum, Turbinenhalle, Pumpenhaus,
          Forschungsinstitut und alle sechs begehbaren Reaktorgebäude. Bediene Schleusentüren,
          Schaltpulte und die elektronische 3D-Upgrade-Tafel direkt in der Anlage.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStartNew}
            className="px-7 py-3.5 text-sm font-display font-bold tracking-wide bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition-colors cursor-pointer shadow-lg"
          >
            Simulation starten
          </button>

          {hasSavedGame && (
            <button
              type="button"
              onClick={onLoadSaved}
              className="px-5 py-3.5 text-sm font-semibold bg-[#141b26] hover:bg-[#1e2938] text-slate-100 border border-[#334155] rounded transition-colors cursor-pointer"
            >
              Spielstand fortsetzen
            </button>
          )}
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="text-xs font-mono-tabular text-slate-400">
        WASD Laufen · Shift Sprint · Maus/Ziehen Umsehen · E / Klick Interagieren · L Mauszeiger sperren · H Not-Pult · P Pause
      </div>
    </div>
  );
};
