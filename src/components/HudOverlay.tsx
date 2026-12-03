import React, { useState } from 'react';
import { Volume2, VolumeX, Pause, ChevronDown, ChevronUp, Lock, Unlock, FlaskConical, Box, AlertTriangle, Droplets, Hammer } from 'lucide-react';
import type {
  CrisisPhase,
  ReactorInstance,
  SimulationState,
  WeatherMode,
} from '../sim/types';
import { REACTOR_SPECS, RESEARCH_TECHS } from '../sim/catalog';
import {
  CRISIS_PHASE_INFO,
  REBUILD_STAGE_META,
  REBUILD_STAGE_ORDER,
  getRebuildStageCost,
} from '../sim/engine';
import { ShopDrawers } from './ShopDrawers';

interface HudOverlayProps {
  sim: SimulationState;
  muted: boolean;
  pointerLocked: boolean;
  hoverHint: string | null;
  nearbySmokeFactor: number;
  onSelectReactor: (uid: string) => void;
  onControlPatch: (
    uid: string,
    patch: Partial<
      Pick<
        ReactorInstance,
        | 'powerTargetPct'
        | 'pumpActive'
        | 'pumpSpeedPct'
        | 'steamValvePct'
        | 'turbineEngaged'
        | 'generatorEngaged'
        | 'scramActive'
        | 'autoControlEnabled'
        | 'emergencyReliefActive'
      >
    >
  ) => void;
  onActivateEmergencyCooling: (uid: string) => void;
  onStartRebuildStage: (uid: string, autoChain: boolean) => void;
  onSetTimeSpeed: (speed: 0 | 1 | 2 | 4) => void;
  onSetWeather: (weather: WeatherMode) => void;
  onTogglePointerLock: () => void;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenModelStudio: () => void;
}

function getCrisisBadgeStyle(phase: CrisisPhase): string {
  switch (phase) {
    case 5:
      return 'bg-[#360d11]/95 border-red-500 text-red-200';
    case 4:
      return 'bg-[#361012]/95 border-red-500 text-red-200';
    case 3:
      return 'bg-[#331b0a]/95 border-orange-500 text-orange-200';
    case 2:
      return 'bg-[#29200b]/95 border-amber-500 text-amber-200';
    default:
      return 'bg-[#0b1f17]/90 border-emerald-600/60 text-emerald-300';
  }
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  sim,
  muted,
  pointerLocked,
  hoverHint,
  nearbySmokeFactor,
  onSelectReactor,
  onControlPatch,
  onActivateEmergencyCooling,
  onStartRebuildStage,
  onSetTimeSpeed,
  onSetWeather,
  onTogglePointerLock,
  onToggleMute,
  onOpenPause,
  onOpenModelStudio,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [gaugesOpen, setGaugesOpen] = useState(false);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'KeyH') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const selected = sim.reactors.find((r) => r.uid === sim.selectedReactorUid) ?? sim.reactors[0];
  const rSpec = REACTOR_SPECS[selected.typeId];
  const hasTempGauge = sim.unlockedGauges.includes('core_temperature');
  const hasPressureGauge = sim.unlockedGauges.includes('steam_pressure');
  const hasWarnGauge = sim.unlockedGauges.includes('system_warnings');
  const hasAuto = sim.upgrades.autoCoolant > 0 || sim.upgrades.autoScram > 0;

  const activeResearchSpec = sim.research.active ? RESEARCH_TECHS[sim.research.active.techId] : null;
  const activeResearchPct = sim.research.active
    ? Math.min(100, Math.round((sim.research.active.elapsedSec / sim.research.active.totalSec) * 100))
    : 0;

  const hh = Math.floor(sim.timeOfDayHours).toString().padStart(2, '0');
  const mm = Math.floor((sim.timeOfDayHours % 1) * 60)
    .toString()
    .padStart(2, '0');

  const phaseInfo = CRISIS_PHASE_INFO[selected.crisisPhase];
  const activeRebuildStage = selected.rebuildStage === 'none' ? 'demolish' : selected.rebuildStage;
  const currentStageMeta = REBUILD_STAGE_META[activeRebuildStage];
  const currentStageCost =
    selected.rebuildProgressPct > 0 ? 0 : getRebuildStageCost(rSpec, activeRebuildStage);
  const totalRemainingRebuildCost = REBUILD_STAGE_ORDER.slice(
    REBUILD_STAGE_ORDER.indexOf(activeRebuildStage)
  ).reduce((acc, st, idx) => {
    if (idx === 0 && selected.rebuildProgressPct > 0) return acc;
    return acc + getRebuildStageCost(rSpec, st);
  }, 0);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 md:p-4">
      {/* First-Person Disaster Smoke / Ash Visibility Vignette near destroyed buildings */}
      {nearbySmokeFactor > 0.02 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            opacity: Math.min(0.65, nearbySmokeFactor * 0.72),
            background:
              'radial-gradient(circle at 50% 45%, rgba(28, 25, 23, 0.15) 15%, rgba(20, 18, 17, 0.72) 85%)',
          }}
        />
      )}

      {/* Subtle First-Person Crosshair */}
      <div className="fixed inset-0 flex items-center justify-center pointer-events-none">
        <div
          className={`w-2.5 h-2.5 rounded-full border transition-transform ${
            hoverHint
              ? 'border-amber-400 bg-amber-400/35 scale-125'
              : 'border-slate-200/55 bg-white/10 scale-100'
          }`}
        />
      </div>

      {/* TOP PERIMETER BAR */}
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-3">
        {/* Top-Left: Economy, Active Reactor & Active Research */}
        <div className="flex flex-col gap-1.5 pointer-events-auto">
          <div className="flex flex-wrap items-center gap-4 px-3.5 py-2 bg-[#0c1017]/90 border border-[#2a3444] rounded shadow-lg">
            <div>
              <div className="text-[10px] font-medium text-slate-400">KAPITAL</div>
              <div className="text-base font-mono-tabular font-bold text-emerald-400 leading-tight">
                ${Math.round(sim.cash).toLocaleString('en-US')}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-slate-400">BILANZ</div>
              <div
                className={`text-sm font-mono-tabular font-semibold leading-tight ${
                  sim.netRatePerSec >= 0 ? 'text-emerald-300' : 'text-red-400'
                }`}
              >
                {sim.netRatePerSec >= 0 ? '+' : ''}
                ${Math.round(sim.netRatePerSec)}/s
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-slate-400">NETZOUTPUT</div>
              <div className="text-sm font-mono-tabular font-semibold text-sky-400 leading-tight">
                {Math.round(sim.totalElectricMw)} / {sim.gridCapacityMw} MW
              </div>
            </div>
            <div>
              <div className="text-[10px] font-medium text-slate-400">STROMPREIS</div>
              <div className="text-sm font-mono-tabular font-semibold text-amber-400 leading-tight">
                ${sim.marketPricePerMwh}/MWh
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {sim.reactors.map((r) => {
              const isSel = r.uid === selected.uid;
              const statusTone =
                r.status === 'melted' || r.crisisPhase >= 4
                  ? 'border-red-500 text-red-300'
                  : r.crisisPhase === 3
                  ? 'border-orange-500 text-orange-300'
                  : r.crisisPhase === 2
                  ? 'border-amber-500 text-amber-300'
                  : isSel
                  ? 'border-amber-400 text-white'
                  : 'border-[#273140] text-slate-300';
              return (
                <button
                  key={r.uid}
                  type="button"
                  onClick={() => onSelectReactor(r.uid)}
                  className={`px-2.5 py-1 text-xs font-mono-tabular font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    isSel ? 'bg-[#1b2432]' : 'bg-[#0c1017]/90 hover:bg-[#161e2b]'
                  } ${statusTone}`}
                >
                  {r.name} · {r.status === 'melted' ? `P5 BAU ${Math.round(r.rebuildProgressPct)}%` : `${r.electricOutputMw}MW`}
                </button>
              );
            })}

            {activeResearchSpec && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono-tabular bg-[#0b1626]/95 border border-sky-600/70 text-sky-300 rounded">
                <FlaskConical className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  {activeResearchSpec.name} ({activeResearchPct}%)
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Top-Right: Clock, Speed, Weather, Pointer-Lock, Mute, Pause */}
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-[#0c1017]/90 border border-[#2a3444] rounded shadow-lg text-xs font-mono-tabular">
            <span className="text-slate-300">
              Tag {sim.dayCount} · {hh}:{mm}
            </span>
            <div className="flex items-center gap-0.5 ml-1">
              {([0, 1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSetTimeSpeed(spd)}
                  className={`px-2 py-0.5 text-[11px] rounded cursor-pointer ${
                    sim.timeSpeed === spd
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-[#161e2a] text-slate-300 hover:bg-[#222d3f]'
                  }`}
                >
                  {spd === 0 ? 'Stop' : `${spd}x`}
                </button>
              ))}
            </div>
          </div>

          <label className="sr-only" htmlFor="weather-select">
            Wetter
          </label>
          <select
            id="weather-select"
            aria-label="Wetter wählen"
            value={sim.weather}
            onChange={(e) => onSetWeather(e.target.value as WeatherMode)}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#0c1017]/95 text-slate-200 border border-[#2a3444] rounded cursor-pointer"
          >
            <option value="clear">Wetter: Klar</option>
            <option value="rain">Wetter: Regen</option>
            <option value="fog">Wetter: Nebel</option>
            <option value="snow">Wetter: Schnee</option>
          </select>

          <button
            type="button"
            onClick={onTogglePointerLock}
            title="Ego-Mausblick sperren/freigeben [L]"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
              pointerLocked
                ? 'bg-emerald-950/90 border-emerald-600/80 text-emerald-300'
                : 'bg-[#0c1017]/90 hover:bg-[#18202c] border-[#2a3444] text-slate-200'
            }`}
          >
            {pointerLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            {pointerLocked ? 'Maus gesperrt [Esc]' : 'Mausblick [L]'}
          </button>

          <button
            type="button"
            aria-label={muted ? 'Ton einschalten' : 'Ton stummschalten'}
            onClick={onToggleMute}
            className="p-2 bg-[#0c1017]/90 hover:bg-[#18202c] text-slate-200 border border-[#2a3444] rounded cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            aria-label="Menü und Pause öffnen"
            onClick={onOpenPause}
            className="p-2 bg-[#0c1017]/90 hover:bg-[#18202c] text-slate-200 border border-[#2a3444] rounded cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* NON-BLOCKING CENTER CRISIS / EVENT / HOVER PROMPT */}
      <div className="relative z-10 flex flex-col items-center gap-1.5 pointer-events-none">
        {(selected.crisisPhase >= 2 || selected.status === 'melted') && (
          <div
            className={`px-4 py-1.5 border rounded shadow-lg text-xs font-mono-tabular flex flex-wrap items-center gap-3 ${getCrisisBadgeStyle(
              selected.crisisPhase
            )}`}
          >
            <span className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {phaseInfo.label}
            </span>
            {selected.crisisCause && <span className="opacity-90">{selected.crisisCause}</span>}
            {selected.status !== 'melted' && selected.crisisEtaSec !== null && (
              <span className="font-bold text-white">
                ETA: {Math.ceil(selected.crisisEtaSec)}s
              </span>
            )}
            {selected.status !== 'melted' && (
              <span className="opacity-85">
                Eskalation: {Math.round(selected.crisisProgress * 100)}%
              </span>
            )}
          </div>
        )}

        {selected.coolingFaultMessage && selected.status !== 'melted' && (
          <div className="px-3.5 py-1 bg-[#1e1509]/95 border border-amber-500/80 text-amber-200 text-xs font-mono-tabular rounded shadow">
            Kühlkreis: {selected.coolingFaultMessage}
          </div>
        )}

        {sim.lastWarningBanner && (
          <div className="px-4 py-1.5 bg-[#2a0e12]/95 border border-red-500 text-red-200 text-xs font-mono-tabular font-semibold rounded shadow-lg">
            {sim.lastWarningBanner}
          </div>
        )}

        {sim.activeEvents.map((ev) => (
          <div
            key={ev.id}
            className={`px-3.5 py-1 text-xs font-medium rounded border shadow ${
              ev.severity === 'warning'
                ? 'bg-[#261a0c]/95 border-amber-500/80 text-amber-200'
                : 'bg-[#0e1a29]/95 border-sky-500/70 text-sky-200'
            }`}
          >
            {ev.title}: {ev.message} ({Math.ceil(ev.remainingSec)}s)
          </div>
        ))}

        {hoverHint && (
          <div className="px-3.5 py-1 bg-[#0c1017]/95 border border-amber-500/80 text-amber-300 text-xs font-mono-tabular rounded shadow">
            {hoverHint}
          </div>
        )}
      </div>

      {/* COLLAPSIBLE BOTTOM CONTROL DOCK */}
      <div className="relative z-10 w-full max-w-[1140px] mx-auto flex flex-col items-center">
        {!dockCollapsed && (
          <ShopDrawers
            open={gaugesOpen}
            sim={sim}
            selectedReactor={selected}
            onClose={() => setGaugesOpen(false)}
          />
        )}

        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-[#0e131b]/95 hover:bg-[#192230] text-slate-300 border border-b-0 border-[#2b3545] rounded-t cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          {dockCollapsed ? 'Notfall-Pult einblenden [H]' : 'Notfall-Pult ausblenden [H]'}
        </button>

        {!dockCollapsed && (
          <div className="w-full bg-[#0c1017]/95 border border-[#2b3545] rounded shadow-2xl p-3 pointer-events-auto">
            {/* Telemetry Strip + Multi-Loop Cooling Summary + Instrument Drawer Toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#202938]">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono-tabular">
                <span className="font-semibold text-slate-100">{selected.name}</span>
                <span className="text-emerald-400">
                  Leistung: {Math.round(selected.actualThermalPct)}% ({selected.thermalMw} MWth)
                </span>
                <span className="text-sky-400">Output: {selected.electricOutputMw} MW</span>
                <span className={hasTempGauge ? 'text-amber-300' : 'text-slate-500'}>
                  Temp: {hasTempGauge ? `${Math.round(selected.coreTempC)}°C` : 'Gesperrt'}
                </span>
                <span className={hasPressureGauge ? 'text-slate-200' : 'text-slate-500'}>
                  Druck: {hasPressureGauge ? `${selected.steamPressureBar.toFixed(0)} bar` : 'Gesperrt'}
                </span>
                <span
                  className={
                    selected.coolingState === 'critical_loss'
                      ? 'text-red-400 font-semibold'
                      : selected.coolingState === 'cavitation' || selected.coolingState === 'degraded'
                      ? 'text-amber-400'
                      : 'text-cyan-300'
                  }
                >
                  Kühlung: {Math.round(selected.coolingEfficiencyPct)}% · Primär {selected.primaryLoopFlowKgS}kg/s · Kond {Math.round(selected.condenserTempC)}°C
                  {selected.pumpCavitationPct > 10 ? ` · Kav ${Math.round(selected.pumpCavitationPct)}%` : ''}
                </span>
                {hasWarnGauge && (
                  <span
                    className={
                      selected.crisisPhase >= 4 || selected.status === 'melted'
                        ? 'text-red-400 font-bold'
                        : selected.crisisPhase >= 2
                        ? 'text-amber-400 font-semibold'
                        : 'text-emerald-400'
                    }
                  >
                    [{phaseInfo.shortLabel}]
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenModelStudio}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap bg-[#151c28] hover:bg-[#1e2839] text-amber-300 border-amber-600/50"
                >
                  <Box className="w-3.5 h-3.5" />
                  3D-CAD / Printables
                </button>
                <button
                  type="button"
                  onClick={() => setGaugesOpen((o) => !o)}
                  className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    gaugesOpen
                      ? 'bg-amber-500 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-[#151c28] hover:bg-[#1e2839] text-slate-200 border-[#2b3648]'
                  }`}
                >
                  Instrumente ({sim.unlockedGauges.length}/12)
                </button>
              </div>
            </div>

            {/* Direct Manual Plant Controls OR 4-Phase Visible Reconstruction Panel */}
            {selected.status === 'melted' ? (
              <div className="flex flex-col gap-2.5 py-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-red-300 flex items-center gap-1.5">
                      <Hammer className="w-3.5 h-3.5 text-amber-400" />
                      Gebäudezerstörung (Phase 5) — Sichtbarer Wiederaufbau in 4 Bauphasen
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Aktuelle Phase: <span className="text-amber-300 font-medium">{currentStageMeta.title}</span> — {currentStageMeta.subtitle}
                    </div>
                  </div>
                  <div className="text-xs font-mono-tabular text-slate-300">
                    Trümmer geräumt: <span className="text-amber-300 font-semibold">{Math.round(selected.debrisClearedPct)}%</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {REBUILD_STAGE_ORDER.map((st, idx) => {
                    const currentIdx = REBUILD_STAGE_ORDER.indexOf(activeRebuildStage);
                    const done = selected.rebuildStage !== 'none' && idx < currentIdx;
                    const active = st === activeRebuildStage && selected.rebuildActive;
                    const isCurrent = st === activeRebuildStage;
                    return (
                      <div
                        key={st}
                        className={`px-2.5 py-1.5 rounded border text-[11px] font-mono-tabular ${
                          done
                            ? 'bg-emerald-950/60 border-emerald-600/60 text-emerald-300'
                            : active
                            ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                            : isCurrent
                            ? 'bg-[#171d29] border-amber-500/50 text-slate-200'
                            : 'bg-[#10151e] border-[#252f3f] text-slate-500'
                        }`}
                      >
                        <div className="font-semibold truncate">{REBUILD_STAGE_META[st].title}</div>
                        <div className="mt-1 h-1.5 w-full bg-[#090c12] rounded overflow-hidden">
                          <div
                            className={`h-full transition-all ${done ? 'bg-emerald-400' : 'bg-amber-400'}`}
                            style={{ width: `${done ? 100 : isCurrent ? Math.round(selected.rebuildProgressPct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={selected.rebuildActive || sim.cash < currentStageCost}
                    onClick={() => onStartRebuildStage(selected.uid, false)}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#1d2738] hover:bg-[#27354c] disabled:bg-[#171c26] disabled:text-slate-500 text-amber-300 border border-amber-500/50 rounded cursor-pointer disabled:cursor-not-allowed"
                  >
                    {selected.rebuildActive
                      ? `Bauphase läuft (${Math.round(selected.rebuildProgressPct)}%)`
                      : `Aktuelle Phase starten ($${currentStageCost.toLocaleString('en-US')})`}
                  </button>
                  <button
                    type="button"
                    disabled={(selected.rebuildActive && selected.rebuildAutoChain) || sim.cash < currentStageCost}
                    onClick={() => onStartRebuildStage(selected.uid, true)}
                    className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 disabled:bg-[#1f2530] disabled:text-slate-500 text-slate-950 rounded cursor-pointer disabled:cursor-not-allowed"
                  >
                    {selected.rebuildActive && selected.rebuildAutoChain
                      ? 'Vollständiger Wiederaufbau läuft...'
                      : `Kompletten Wiederaufbau starten ($${totalRemainingRebuildCost.toLocaleString('en-US')})`}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-7 gap-2.5 items-center">
                {/* 1. Control Rods / Reactor Power */}
                <div className="col-span-2 md:col-span-1 flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] font-mono-tabular">
                    <span className="text-slate-400">Steuerstäbe</span>
                    <span className="text-slate-100 font-semibold">{Math.round(selected.powerTargetPct)}%</span>
                  </div>
                  <input
                    aria-label="Steuerstäbe Reaktorleistung"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selected.powerTargetPct)}
                    disabled={selected.scramActive}
                    onChange={(e) =>
                      onControlPatch(selected.uid, { powerTargetPct: Number(e.target.value) })
                    }
                    className="industrial-slider w-full"
                  />
                </div>

                {/* 2. Cooling Pump Switch + Speed */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onControlPatch(selected.uid, { pumpActive: !selected.pumpActive })
                      }
                      className={`px-2 py-1 text-[11px] font-semibold rounded border cursor-pointer whitespace-nowrap ${
                        selected.pumpActive
                          ? 'bg-emerald-900/70 border-emerald-500/70 text-emerald-200'
                          : 'bg-red-950/70 border-red-600/70 text-red-200'
                      }`}
                    >
                      Pumpe: {selected.pumpActive ? 'EIN' : 'AUS'}
                    </button>
                    <span className="text-[11px] font-mono-tabular text-slate-300">
                      {Math.round(selected.pumpSpeedPct)}%
                    </span>
                  </div>
                  <input
                    aria-label="Kühlpumpen-Drehzahl"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selected.pumpSpeedPct)}
                    onChange={(e) =>
                      onControlPatch(selected.uid, { pumpSpeedPct: Number(e.target.value) })
                    }
                    className="industrial-slider w-full"
                  />
                </div>

                {/* 3. Steam Valve */}
                <div className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] font-mono-tabular">
                    <span className="text-slate-400">Dampfventil</span>
                    <span className="text-slate-100 font-semibold">{Math.round(selected.steamValvePct)}%</span>
                  </div>
                  <input
                    aria-label="Dampfventil Öffnung"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selected.steamValvePct)}
                    onChange={(e) =>
                      onControlPatch(selected.uid, { steamValvePct: Number(e.target.value) })
                    }
                    className="industrial-slider w-full"
                  />
                </div>

                {/* 4. Turbine & Generator Breakers */}
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onControlPatch(selected.uid, { turbineEngaged: !selected.turbineEngaged })
                    }
                    className={`w-full py-1 px-2 text-[11px] font-semibold rounded border cursor-pointer ${
                      selected.turbineEngaged
                        ? 'bg-sky-900/70 border-sky-500/70 text-sky-100'
                        : 'bg-[#18202c] border-[#2f3b4e] text-slate-400'
                    }`}
                  >
                    Turbine: {selected.turbineEngaged ? 'EIN' : 'AUS'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onControlPatch(selected.uid, { generatorEngaged: !selected.generatorEngaged })
                    }
                    className={`w-full py-1 px-2 text-[11px] font-semibold rounded border cursor-pointer ${
                      selected.generatorEngaged
                        ? 'bg-emerald-900/70 border-emerald-500/70 text-emerald-100'
                        : 'bg-[#18202c] border-[#2f3b4e] text-slate-400'
                    }`}
                  >
                    Generator: {selected.generatorEngaged ? 'SYNC' : 'AUS'}
                  </button>
                </div>

                {/* 5. Emergency Coolant & Steam Relief */}
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={selected.emergencyCoolantSec > 0 || selected.emergencyCoolantCooldownSec > 0}
                    onClick={() => onActivateEmergencyCooling(selected.uid)}
                    className={`w-full py-1 px-2 text-[11px] font-semibold rounded border cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1 ${
                      selected.emergencyCoolantSec > 0
                        ? 'bg-cyan-600 border-cyan-300 text-slate-950'
                        : selected.emergencyCoolantCooldownSec > 0
                        ? 'bg-[#131822] border-[#242c3a] text-slate-500'
                        : 'bg-cyan-950/80 hover:bg-cyan-900/80 border-cyan-500/70 text-cyan-200'
                    }`}
                  >
                    <Droplets className="w-3 h-3 shrink-0" />
                    {selected.emergencyCoolantSec > 0
                      ? `Notkühlung ${Math.ceil(selected.emergencyCoolantSec)}s`
                      : selected.emergencyCoolantCooldownSec > 0
                      ? `Bereit ${Math.ceil(selected.emergencyCoolantCooldownSec)}s`
                      : 'Bor-Notkühlung'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onControlPatch(selected.uid, {
                        emergencyReliefActive: !selected.emergencyReliefActive,
                      })
                    }
                    className={`w-full py-1 px-2 text-[11px] font-semibold rounded border cursor-pointer ${
                      selected.emergencyReliefActive
                        ? 'bg-amber-600 border-amber-400 text-slate-950'
                        : 'bg-[#18202c] hover:bg-[#222d3f] border-[#324055] text-slate-300'
                    }`}
                  >
                    Ablass: {selected.emergencyReliefActive ? 'OFFEN' : 'ZU'}
                  </button>
                </div>

                {/* 6. Optional Automation Switch */}
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    disabled={!hasAuto}
                    onClick={() =>
                      onControlPatch(selected.uid, {
                        autoControlEnabled: !selected.autoControlEnabled,
                      })
                    }
                    className={`w-full py-2 px-2 text-[11px] font-semibold rounded border cursor-pointer disabled:cursor-not-allowed ${
                      !hasAuto
                        ? 'bg-[#131822] border-[#242c3a] text-slate-600'
                        : selected.autoControlEnabled
                        ? 'bg-amber-500 border-amber-400 text-slate-950'
                        : 'bg-[#18202c] border-[#324055] text-slate-200'
                    }`}
                  >
                    {!hasAuto
                      ? 'Automatik gesperrt'
                      : selected.autoControlEnabled
                      ? 'Automatik: AKTIV'
                      : 'Automatik: AUS'}
                  </button>
                  <div className="text-[10px] text-center text-slate-500 font-mono-tabular">
                    {hasAuto ? 'PID / Auto-SCRAM bereit' : 'An 3D-Upgrade-Tafel'}
                  </div>
                </div>

                {/* 7. Emergency SCRAM */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      onControlPatch(selected.uid, { scramActive: !selected.scramActive })
                    }
                    className={`w-full py-2.5 px-3 text-xs font-display font-bold tracking-wide rounded border cursor-pointer transition-colors ${
                      selected.scramActive
                        ? 'bg-amber-600 hover:bg-amber-500 border-amber-400 text-slate-950'
                        : 'bg-red-700 hover:bg-red-600 border-red-400 text-white'
                    }`}
                  >
                    {selected.scramActive ? 'SCRAM ZURÜCKSETZEN' : 'NOT-SCRAM'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
