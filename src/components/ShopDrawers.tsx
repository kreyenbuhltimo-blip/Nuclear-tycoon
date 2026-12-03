import React from 'react';
import { ALL_GAUGE_IDS } from '../sim/catalog';
import type { ReactorInstance, SimulationState } from '../sim/types';
import { GaugeCard } from './GaugeWidgets';

interface InstrumentDrawerProps {
  open: boolean;
  sim: SimulationState;
  selectedReactor: ReactorInstance;
  onClose: () => void;
}

export const ShopDrawers: React.FC<InstrumentDrawerProps> = ({
  open,
  sim,
  selectedReactor,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="mb-2 w-full bg-[#0e131b]/95 border border-[#2b3545] rounded shadow-2xl overflow-hidden pointer-events-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#141b25] border-b border-[#263040]">
        <div>
          <div className="text-xs font-display font-semibold tracking-wide text-slate-200">
            Kontrollraum-Instrumente · {selectedReactor.name} ({sim.unlockedGauges.length}/12 aktiv)
          </div>
          <div className="text-[11px] text-slate-400">
            Neue Anzeigen, Upgrades und Reaktoren direkt an der elektronischen 3D-Upgrade-Tafel im Kontrollraum kaufen.
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-2.5 py-1 text-xs font-medium text-slate-300 hover:text-white bg-[#1e2736] hover:bg-[#2a364a] rounded cursor-pointer"
        >
          Schließen
        </button>
      </div>

      <div className="p-3.5 pb-4 max-h-[42vh] overflow-y-auto industrial-scroll">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {ALL_GAUGE_IDS.map((gId) => (
            <GaugeCard
              key={gId}
              gaugeId={gId}
              reactor={selectedReactor}
              unlocked={sim.unlockedGauges.includes(gId)}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
