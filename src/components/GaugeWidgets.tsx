import React from 'react';
import type { GaugeId, ReactorInstance } from '../sim/types';
import { GAUGE_SPECS, REACTOR_SPECS } from '../sim/catalog';

interface GaugeCardProps {
  gaugeId: GaugeId;
  reactor: ReactorInstance;
  unlocked: boolean;
  onUnlockRequest?: () => void;
}

function AnalogArc({
  fraction,
  tone,
}: {
  fraction: number;
  tone: 'normal' | 'warning' | 'critical';
}) {
  const clamped = Math.max(0, Math.min(1, fraction));
  const angleDeg = -130 + clamped * 260;
  const strokeColor =
    tone === 'critical' ? '#ef4444' : tone === 'warning' ? '#f59e0b' : '#22c55e';

  return (
    <svg viewBox="0 0 80 56" className="w-16 h-11 shrink-0" aria-hidden="true">
      <path
        d="M 12 46 A 30 30 0 1 1 68 46"
        fill="none"
        stroke="#222a36"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path
        d="M 12 46 A 30 30 0 1 1 68 46"
        fill="none"
        stroke={strokeColor}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray={`${clamped * 138} 160`}
      />
      <g transform={`translate(40, 40) rotate(${angleDeg})`}>
        <line x1="0" y1="2" x2="0" y2="-24" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="0" cy="0" r="3.5" fill="#94a3b8" />
      </g>
    </svg>
  );
}

export const GaugeCard: React.FC<GaugeCardProps> = ({
  gaugeId,
  reactor,
  unlocked,
  onUnlockRequest,
}) => {
  const spec = GAUGE_SPECS[gaugeId];
  const rSpec = REACTOR_SPECS[reactor.typeId];

  if (!unlocked) {
    return (
      <div className="flex flex-col justify-between p-2.5 bg-[#0e1218] border border-[#222a36] rounded">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500 truncate">{spec.label}</span>
          <span className="text-[10px] font-mono-tabular text-amber-500/90">
            ${spec.cost.toLocaleString('en-US')}
          </span>
        </div>
        <div className="my-2 text-xs text-slate-600 font-mono-tabular">SENSOR GESPERRT</div>
        {onUnlockRequest && (
          <button
            type="button"
            onClick={onUnlockRequest}
            className="w-full py-1 px-2 text-[11px] font-medium bg-[#1a222e] hover:bg-[#253041] text-slate-200 border border-[#324054] rounded transition-colors cursor-pointer"
          >
            Kaufen
          </button>
        )}
      </div>
    );
  }

  let valueText = '--';
  let fraction = 0;
  let tone: 'normal' | 'warning' | 'critical' = 'normal';

  switch (gaugeId) {
    case 'reactor_power':
      valueText = `${Math.round(reactor.actualThermalPct)}% (${reactor.thermalMw} MWth)`;
      fraction = reactor.actualThermalPct / 110;
      tone = reactor.actualThermalPct > 95 ? 'warning' : 'normal';
      break;
    case 'electricity_output':
      valueText = `${reactor.electricOutputMw} MW`;
      fraction = reactor.electricOutputMw / Math.max(100, rSpec.maxThermalMw * rSpec.baseEfficiency * 1.4);
      break;
    case 'core_temperature':
      valueText = `${Math.round(reactor.coreTempC)} °C`;
      fraction = (reactor.coreTempC - 40) / (rSpec.meltdownTempC - 40);
      tone =
        reactor.coreTempC >= rSpec.criticalTempC
          ? 'critical'
          : reactor.coreTempC >= rSpec.warningTempC
          ? 'warning'
          : 'normal';
      break;
    case 'core_stress':
      valueText = `${Math.round(reactor.coreStressPct)} %`;
      fraction = reactor.coreStressPct / 100;
      tone = reactor.coreStressPct >= 80 ? 'critical' : reactor.coreStressPct >= 50 ? 'warning' : 'normal';
      break;
    case 'cooling_efficiency':
      valueText = `${Math.round(reactor.coolingEfficiencyPct)} %${
        reactor.coolingState === 'cavitation' ? ' (KAV)' : reactor.coolingState === 'critical_loss' ? ' (VERLUST)' : ''
      }`;
      fraction = reactor.coolingEfficiencyPct / 100;
      tone =
        reactor.coolingState === 'critical_loss' || reactor.coolingEfficiencyPct < 35
          ? 'critical'
          : reactor.coolingState === 'cavitation' || reactor.coolingEfficiencyPct < 65
          ? 'warning'
          : 'normal';
      break;
    case 'coolant_flow':
      valueText = `${reactor.coolantFlowKgS} kg/s`;
      fraction = reactor.coolantFlowKgS / 4200;
      tone = !reactor.pumpActive ? 'critical' : reactor.pumpCavitationPct > 25 ? 'warning' : 'normal';
      break;
    case 'steam_pressure':
      valueText = `${reactor.steamPressureBar.toFixed(1)} bar`;
      fraction = reactor.steamPressureBar / rSpec.maxPressureBar;
      tone = reactor.steamPressureBar > rSpec.maxPressureBar * 0.95 ? 'critical' : 'normal';
      break;
    case 'turbine_efficiency':
      valueText = `${Math.round(reactor.turbineEfficiencyPct)}% · ${Math.round(reactor.turbineRpm)} RPM`;
      fraction = reactor.turbineEfficiencyPct / 100;
      tone = !reactor.turbineEngaged ? 'warning' : 'normal';
      break;
    case 'reactor_stability':
      valueText = `${Math.round(reactor.stabilityPct)} %`;
      fraction = reactor.stabilityPct / 100;
      tone = reactor.stabilityPct < 45 ? 'critical' : reactor.stabilityPct < 70 ? 'warning' : 'normal';
      break;
    case 'system_warnings':
      valueText =
        reactor.status === 'melted'
          ? reactor.rebuildActive
            ? `BAU ${Math.round(reactor.rebuildProgressPct)}%`
            : 'KATASTROPHE (P5)'
          : reactor.crisisPhase === 4
          ? `PHASE 4 (${reactor.crisisEtaSec !== null ? `${Math.ceil(reactor.crisisEtaSec)}s` : 'KRITISCH'})`
          : reactor.crisisPhase === 3
          ? 'PHASE 3 STÖRUNG'
          : reactor.crisisPhase === 2
          ? 'PHASE 2 WARNUNG'
          : reactor.status === 'scram'
          ? 'SCRAM AKTIV'
          : 'PHASE 1 NOMINAL';
      fraction =
        reactor.status === 'melted' || reactor.crisisPhase === 4
          ? 1
          : reactor.crisisPhase === 3
          ? 0.72
          : reactor.crisisPhase === 2
          ? 0.42
          : 0.14;
      tone =
        reactor.status === 'melted' || reactor.crisisPhase >= 4
          ? 'critical'
          : reactor.crisisPhase >= 2
          ? 'warning'
          : 'normal';
      break;
    case 'generator_status':
      valueText = reactor.generatorEngaged && reactor.electricOutputMw > 0 ? '50.0 Hz SYNC' : 'GETRENNT';
      fraction = reactor.generatorEngaged && reactor.electricOutputMw > 0 ? 0.85 : 0.05;
      tone = reactor.generatorEngaged ? 'normal' : 'warning';
      break;
    case 'maintenance_status':
      valueText = `${Math.round(reactor.maintenanceHealthPct)} %`;
      fraction = reactor.maintenanceHealthPct / 100;
      tone = reactor.maintenanceHealthPct < 35 ? 'critical' : reactor.maintenanceHealthPct < 65 ? 'warning' : 'normal';
      break;
  }

  const borderTone =
    tone === 'critical'
      ? 'border-red-500/80 bg-[#1c1012]'
      : tone === 'warning'
      ? 'border-amber-500/60 bg-[#19160f]'
      : 'border-[#273140] bg-[#10151d]';

  const valueColor =
    tone === 'critical'
      ? 'text-red-400'
      : tone === 'warning'
      ? 'text-amber-400'
      : 'text-emerald-400';

  return (
    <div className={`flex items-center justify-between gap-2 p-2.5 border rounded ${borderTone}`}>
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-slate-400 truncate">{spec.label}</div>
        <div className={`text-sm font-mono-tabular font-semibold mt-0.5 truncate ${valueColor}`}>
          {valueText}
        </div>
      </div>
      <AnalogArc fraction={fraction} tone={tone} />
    </div>
  );
};
