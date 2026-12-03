import React, { useState } from 'react';
import { Volume2, VolumeX, Pause, ChevronDown, ChevronUp, Lock, Unlock, FlaskConical, Box } from 'lucide-react';
import type {
  ReactorInstance,
  SimulationState,
  WeatherMode,
} from '../sim/types';
import { REACTOR_SPECS, RESEARCH_TECHS } from '../sim/catalog';
import { ShopDrawers } from './ShopDrawers';

interface HudOverlayProps {
  sim: SimulationState;
  muted: boolean;
  pointerLocked: boolean;
  hoverHint: string | null;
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
      >
    >
  ) => void;
  onSetTimeSpeed: (speed: 0 | 1 | 2 | 4) => void;
  onSetWeather: (weather: WeatherMode) => void;
  onTogglePointerLock: () => void;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onRepairReactor: (uid: string) => void;
  onOpenModelStudio: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  sim,
  muted,
  pointerLocked,
  hoverHint,
  onSelectReactor,
  onControlPatch,
  onSetTimeSpeed,
  onSetWeather,
  onTogglePointerLock,
  onToggleMute,
  onOpenPause,
  onRepairReactor,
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

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 md:p-4">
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
      <div className="flex flex-wrap items-start justify-between gap-3">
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
                r.status === 'melted' || r.status === 'critical'
                  ? 'border-red-500 text-red-300'
                  : r.status === 'warning'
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
                  {r.name} · {r.electricOutputMw}MW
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

      {/* NON-BLOCKING CENTER WARNING / EVENT / HOVER PROMPT */}
      <div className="flex flex-col items-center gap-1.5 pointer-events-none">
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
      <div className="w-full max-w-[1060px] mx-auto flex flex-col items-center">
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
            {/* Telemetry Strip + In-World Navigation Reminder + Read-Only Gauges Toggle */}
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
                {hasWarnGauge && (
                  <span
                    className={
                      selected.status === 'critical' || selected.status === 'melted'
                        ? 'text-red-400 font-bold'
                        : selected.status === 'warning'
                        ? 'text-amber-400 font-semibold'
                        : 'text-emerald-400'
                    }
                  >
                    [{selected.status.toUpperCase()}]
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden lg:inline text-[11px] font-mono-tabular text-slate-400">
                  Ausbau: 3D-Tafel Kontrollraum · Forschung: Ost-Institut
                </span>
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

            {/* Direct Manual Plant Controls */}
            {selected.status === 'melted' ? (
              <div className="flex flex-wrap items-center justify-between gap-3 py-1">
                <div className="text-xs text-red-300 font-medium">
                  Dieser Reaktor hat eine Kernschmelze erlitten und ist außer Betrieb.
                </div>
                <button
                  type="button"
                  disabled={sim.cash < Math.round(rSpec.buildCost * 0.65)}
                  onClick={() => onRepairReactor(selected.uid)}
                  className="px-4 py-2 text-xs font-bold bg-red-600 hover:bg-red-500 disabled:bg-[#1f2530] disabled:text-slate-500 text-white rounded cursor-pointer disabled:cursor-not-allowed"
                >
                  Dekontaminieren &amp; Wiederaufbau (${Math.round(rSpec.buildCost * 0.65).toLocaleString('en-US')})
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5 items-center">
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

                {/* 5. Optional Automation Switch */}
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

                {/* 6. Emergency SCRAM */}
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
