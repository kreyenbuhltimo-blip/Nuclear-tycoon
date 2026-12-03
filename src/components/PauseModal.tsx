import React from 'react';
import type { SimulationState } from '../sim/types';

interface PauseModalProps {
  sim: SimulationState;
  savedFeedback: boolean;
  onResume: () => void;
  onSave: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  sim,
  savedFeedback,
  onResume,
  onSave,
  onRestart,
  onReturnTitle,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md bg-[#11161f] border border-[#2c3647] rounded p-6 shadow-2xl">
        <h2 className="font-display text-2xl font-bold text-slate-100">Simulation pausiert</h2>
        <p className="text-xs text-slate-400 mt-1">
          Tag {sim.dayCount} · {sim.reactors.length} aktive Reaktorblöcke · {sim.research.completed.length}/12 Technologien
        </p>

        <div className="grid grid-cols-3 gap-2.5 my-5">
          <div className="p-3 bg-[#0b0e14] border border-[#222a36] rounded">
            <div className="text-[11px] text-slate-400">Kapital</div>
            <div className="text-sm font-mono-tabular font-semibold text-emerald-400 mt-0.5">
              ${Math.round(sim.cash).toLocaleString('en-US')}
            </div>
          </div>
          <div className="p-3 bg-[#0b0e14] border border-[#222a36] rounded">
            <div className="text-[11px] text-slate-400">Leistung</div>
            <div className="text-sm font-mono-tabular font-semibold text-sky-400 mt-0.5">
              {Math.round(sim.totalElectricMw)} MW
            </div>
          </div>
          <div className="p-3 bg-[#0b0e14] border border-[#222a36] rounded">
            <div className="text-[11px] text-slate-400">Verkauft</div>
            <div className="text-sm font-mono-tabular font-semibold text-slate-200 mt-0.5">
              {Math.round(sim.totalMwhSold)} MWh
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition-colors cursor-pointer"
          >
            Fortsetzen
          </button>
          <button
            type="button"
            onClick={onSave}
            className="w-full py-2.5 px-4 text-sm font-medium bg-[#19212e] hover:bg-[#232f42] text-slate-100 border border-[#324056] rounded transition-colors cursor-pointer"
          >
            {savedFeedback ? 'Spielstand gespeichert' : 'Kraftwerk speichern'}
          </button>
          <div className="grid grid-cols-2 gap-2.5 mt-1">
            <button
              type="button"
              onClick={onRestart}
              className="py-2 px-3 text-xs font-medium bg-[#161c26] hover:bg-[#261619] text-slate-200 border border-[#2e3848] rounded transition-colors cursor-pointer"
            >
              Neu starten
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="py-2 px-3 text-xs font-medium bg-[#161c26] hover:bg-[#1f2836] text-slate-200 border border-[#2e3848] rounded transition-colors cursor-pointer"
            >
              Hauptmenü
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
