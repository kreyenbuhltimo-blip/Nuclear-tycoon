import React, { useState } from 'react';
import { Atom, CheckCircle2, Clock, Cpu, Droplets, Lock, X, Zap } from 'lucide-react';
import {
  ALL_RESEARCH_IDS,
  RESEARCH_BRANCH_LABELS,
  RESEARCH_TECHS,
} from '../sim/catalog';
import { canStartResearch } from '../sim/engine';
import type { ResearchBranch, ResearchTechId, SimulationState } from '../sim/types';

interface ResearchTerminalModalProps {
  sim: SimulationState;
  onStartResearch: (techId: ResearchTechId) => void;
  onClose: () => void;
}

const BRANCH_ORDER: ResearchBranch[] = ['reactor', 'cooling', 'energy', 'automation'];

function BranchIcon({ branch }: { branch: ResearchBranch }) {
  if (branch === 'reactor') return <Atom className="w-4 h-4 text-amber-400" />;
  if (branch === 'cooling') return <Droplets className="w-4 h-4 text-sky-400" />;
  if (branch === 'energy') return <Zap className="w-4 h-4 text-emerald-400" />;
  return <Cpu className="w-4 h-4 text-purple-400" />;
}

export const ResearchTerminalModal: React.FC<ResearchTerminalModalProps> = ({
  sim,
  onStartResearch,
  onClose,
}) => {
  const [selectedBranch, setSelectedBranch] = useState<ResearchBranch | 'all'>('all');

  const activeSpec = sim.research.active ? RESEARCH_TECHS[sim.research.active.techId] : null;
  const activePct = sim.research.active
    ? Math.min(100, Math.round((sim.research.active.elapsedSec / sim.research.active.totalSec) * 100))
    : 0;
  const activeRemain = sim.research.active
    ? Math.max(0, Math.ceil(sim.research.active.totalSec - sim.research.active.elapsedSec))
    : 0;

  const visibleBranches =
    selectedBranch === 'all' ? BRANCH_ORDER : BRANCH_ORDER.filter((b) => b === selectedBranch);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4"
      data-testid="research-terminal-modal"
    >
      <div className="w-full max-w-5xl max-h-[88vh] flex flex-col bg-[#090f18] border border-[#2a3b52] rounded shadow-2xl overflow-hidden">
        {/* Terminal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-[#0e1726] border-b border-[#223247]">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono-tabular px-2 py-0.5 bg-sky-950 border border-sky-700/70 text-sky-300 rounded">
                R&amp;D TERMINAL // SEKTOR OST
              </span>
              <h2 className="font-display text-lg md:text-xl font-bold text-slate-100">
                Nuklear-Forschungsinstitution · Technologiebaum
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5 font-mono-tabular">
              Abgeschlossen: {sim.research.completed.length} / {ALL_RESEARCH_IDS.length} · Verfügbares Kapital:{' '}
              <span className="text-emerald-400 font-semibold">
                ${Math.round(sim.cash).toLocaleString('en-US')}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#182233] hover:bg-[#23324a] text-slate-200 border border-[#324662] rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
            Schließen [Esc]
          </button>
        </div>

        {/* Active Research Banner */}
        <div className="px-5 py-3 bg-[#0c1420] border-b border-[#1d2a3c]">
          {sim.research.active && activeSpec ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                <span className="text-amber-400 font-semibold">
                  LAUFENDES FORSCHUNGSPROJEKT: {activeSpec.name}
                </span>
                <span className="text-slate-300">
                  {activePct}% · Restzeit ca. {activeRemain}s
                </span>
              </div>
              <div className="w-full h-2.5 bg-[#172130] rounded overflow-hidden border border-[#283952]">
                <div
                  className="h-full bg-emerald-500 transition-all duration-150"
                  style={{ width: `${activePct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-400">
                Ziel: {activeSpec.effectSummary}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-400">
              <span>Kein aktives Projekt. Wähle eine verfügbare Technologie aus einem der 4 Forschungsbereiche.</span>
              <span className="text-sky-400">Simulationszeit muss laufen (1x / 2x / 4x)</span>
            </div>
          )}
        </div>

        {/* Branch Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 px-5 py-2.5 bg-[#0a111b] border-b border-[#1c2838]">
          <button
            type="button"
            onClick={() => setSelectedBranch('all')}
            className={`px-3 py-1 text-xs font-medium rounded border cursor-pointer ${
              selectedBranch === 'all'
                ? 'bg-sky-500 text-slate-950 border-sky-400 font-semibold'
                : 'bg-[#121c2b] text-slate-300 border-[#263549] hover:bg-[#1a283d]'
            }`}
          >
            Alle 4 Zweige
          </button>
          {BRANCH_ORDER.map((b) => {
            const info = RESEARCH_BRANCH_LABELS[b];
            return (
              <button
                key={b}
                type="button"
                onClick={() => setSelectedBranch(b)}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded border cursor-pointer ${
                  selectedBranch === b
                    ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                    : 'bg-[#121c2b] text-slate-300 border-[#263549] hover:bg-[#1a283d]'
                }`}
              >
                <BranchIcon branch={b} />
                {info.title}
              </button>
            );
          })}
        </div>

        {/* Research Tree Columns */}
        <div className="flex-1 overflow-y-auto industrial-scroll p-5">
          <div
            className={`grid gap-4 ${
              visibleBranches.length === 1 ? 'grid-cols-1 max-w-2xl mx-auto' : 'grid-cols-1 md:grid-cols-2'
            }`}
          >
            {visibleBranches.map((branch) => {
              const branchMeta = RESEARCH_BRANCH_LABELS[branch];
              const techs = ALL_RESEARCH_IDS.map((id) => RESEARCH_TECHS[id]).filter((t) => t.branch === branch);
              return (
                <div
                  key={branch}
                  className="flex flex-col gap-2.5 p-3.5 bg-[#0d1420] border border-[#223146] rounded"
                >
                  <div className="flex items-center justify-between border-b border-[#1e2c3f] pb-2">
                    <div className="flex items-center gap-2">
                      <BranchIcon branch={branch} />
                      <div>
                        <div className="text-sm font-display font-bold text-slate-100">{branchMeta.title}</div>
                        <div className="text-[11px] text-slate-400">{branchMeta.subtitle}</div>
                      </div>
                    </div>
                    <span className="text-xs font-mono-tabular text-slate-400">
                      {techs.filter((t) => sim.research.completed.includes(t.id)).length}/{techs.length}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    {techs.map((tech) => {
                      const isDone = sim.research.completed.includes(tech.id);
                      const isActive = sim.research.active?.techId === tech.id;
                      const prereqsMet = tech.prerequisites.every((p) => sim.research.completed.includes(p));
                      const canStart = canStartResearch(sim, tech.id);
                      const affordable = sim.cash >= tech.cost;

                      return (
                        <div
                          key={tech.id}
                          className={`p-3 rounded border ${
                            isDone
                              ? 'bg-[#0b1f1a] border-emerald-700/70'
                              : isActive
                              ? 'bg-[#1f190c] border-amber-500/80'
                              : prereqsMet
                              ? 'bg-[#111a28] border-[#2c3f59]'
                              : 'bg-[#0b1018] border-[#1c2635] opacity-80'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-sm font-semibold text-slate-100">{tech.name}</div>
                              <p className="text-xs text-slate-400 mt-0.5 leading-snug">{tech.description}</p>
                            </div>
                            <span className="text-xs font-mono-tabular text-amber-400 shrink-0">
                              ${tech.cost.toLocaleString('en-US')}
                            </span>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular">
                            <span className="text-sky-300">{tech.effectSummary}</span>
                            <span className="flex items-center gap-1 text-slate-400">
                              <Clock className="w-3 h-3" /> {tech.durationSec}s
                            </span>
                          </div>

                          {tech.prerequisites.length > 0 && (
                            <div className="mt-1.5 text-[11px] text-slate-400">
                              Voraussetzung:{' '}
                              {tech.prerequisites.map((pid) => RESEARCH_TECHS[pid].name).join(', ')}
                            </div>
                          )}

                          <div className="mt-2.5">
                            {isDone ? (
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                                <CheckCircle2 className="w-4 h-4" /> Erforscht &amp; freigeschaltet
                              </div>
                            ) : isActive ? (
                              <div className="text-xs font-semibold text-amber-400 font-mono-tabular">
                                Forschung läuft ({activePct}%)...
                              </div>
                            ) : !prereqsMet ? (
                              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                                <Lock className="w-3.5 h-3.5" /> Vorherige Technologie erforderlich
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={!canStart}
                                onClick={() => onStartResearch(tech.id)}
                                className={`w-full py-1.5 px-3 text-xs font-semibold rounded transition-colors ${
                                  canStart
                                    ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                                    : 'bg-[#1a2332] text-slate-500 border border-[#2a384f] cursor-not-allowed'
                                }`}
                              >
                                {sim.research.active
                                  ? 'Anderes Projekt läuft gerade'
                                  : !affordable
                                  ? `Zu wenig Kapital ($${tech.cost.toLocaleString('en-US')})`
                                  : `Forschung starten ($${tech.cost.toLocaleString('en-US')})`}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
