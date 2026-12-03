import {
  ALL_GAUGE_IDS,
  GAUGE_SPECS,
  REACTOR_SPECS,
  RESEARCH_TECHS,
  UPGRADE_SPECS,
  getUpgradeCost,
} from './catalog';
import type {
  CoolingState,
  CrisisPhase,
  GaugeId,
  PlantEvent,
  ReactorInstance,
  ReactorSpec,
  ReactorStatus,
  ReactorTypeId,
  RebuildStage,
  ResearchTechId,
  SimulationState,
  UpgradeKey,
  WeatherMode,
} from './types';

export const REBUILD_STAGE_ORDER: Exclude<RebuildStage, 'none'>[] = [
  'demolish',
  'clear_debris',
  'structure',
  'machinery',
];

export const REBUILD_STAGE_META: Record<
  Exclude<RebuildStage, 'none'>,
  { title: string; subtitle: string; durationSec: number; costFactor: number }
> = {
  demolish: {
    title: '1. Abriss & Sicherung',
    subtitle: 'Eingestürzte Wände, Kranträger und verstrahlte Dachreste abtragen',
    durationSec: 6.5,
    costFactor: 0.15,
  },
  clear_debris: {
    title: '2. Trümmerbeseitigung',
    subtitle: 'Schuttberge, verbogenen Stahl und zerstörte Rohrleitungen räumen',
    durationSec: 7.5,
    costFactor: 0.15,
  },
  structure: {
    title: '3. Rohbau & Containment',
    subtitle: 'Neue Stahlbetonwände, Sicherheitskuppel und Fundament errichten',
    durationSec: 8.5,
    costFactor: 0.2,
  },
  machinery: {
    title: '4. Reaktor & Technik',
    subtitle: 'Druckbehälter, Hallenkran, Kühlkreisläufe und Leittechnik montieren',
    durationSec: 7.5,
    costFactor: 0.15,
  },
};

export const CRISIS_PHASE_INFO: Record<
  CrisisPhase,
  { label: string; shortLabel: string; description: string }
> = {
  1: {
    label: 'Phase 1: Normalbetrieb',
    shortLabel: 'NORMAL',
    description: 'Alle Primär-, Sekundär- und Tertiärkreise innerhalb der Betriebsparameter.',
  },
  2: {
    label: 'Phase 2: Erste Warnungen',
    shortLabel: 'WARNUNG',
    description: 'Erhöhte Kerntemperatur oder Kühlengpass — Leistung drosseln oder Pumpen hochfahren.',
  },
  3: {
    label: 'Phase 3: Schwerwiegende Störung',
    shortLabel: 'STÖRUNG',
    description: 'Starkes Überhitzen & Leckdampf. Strukturbelastung steigt — SCRAM / Notkühlung prüfen!',
  },
  4: {
    label: 'Phase 4: Kritischer Zustand',
    shortLabel: 'KRITISCH',
    description: 'Unmittelbare Gefahr! Gebäudeschäden sichtbar — sofort SCRAM, Notkühlung & Ablass nutzen!',
  },
  5: {
    label: 'Phase 5: Katastrophenereignis',
    shortLabel: 'KATASTROPHE',
    description: 'Kernversagen und Gebäudezerstörung. Wiederaufbau in 4 Bauphasen erforderlich.',
  },
};

export function getCrisisPhaseLabel(phase: CrisisPhase): string {
  return CRISIS_PHASE_INFO[phase].label;
}

export function getRebuildStageCost(spec: ReactorSpec, stage: Exclude<RebuildStage, 'none'>): number {
  return Math.round(spec.buildCost * REBUILD_STAGE_META[stage].costFactor);
}

export function getNextRebuildStage(current: RebuildStage): Exclude<RebuildStage, 'none'> | null {
  if (current === 'none') return 'demolish';
  const idx = REBUILD_STAGE_ORDER.indexOf(current);
  if (idx < 0 || idx >= REBUILD_STAGE_ORDER.length - 1) return null;
  return REBUILD_STAGE_ORDER[idx + 1];
}

function phaseFromProgress(progress: number, isMelted: boolean): CrisisPhase {
  if (isMelted || progress >= 1) return 5;
  if (progress >= 0.62) return 4;
  if (progress >= 0.3) return 3;
  if (progress >= 0.08) return 2;
  return 1;
}

export function createReactorInstance(
  typeId: ReactorTypeId,
  padIndex: number,
  uid: string,
  starter = false
): ReactorInstance {
  const spec = REACTOR_SPECS[typeId];
  const initOut = starter ? Math.round(spec.maxThermalMw * 0.38 * spec.baseEfficiency * 0.54) : 0;
  return {
    uid,
    padIndex,
    typeId,
    name: `Block ${padIndex + 1} (${spec.shortLabel})`,
    powerTargetPct: starter ? 38 : 0,
    pumpActive: starter,
    pumpSpeedPct: starter ? 60 : 0,
    steamValvePct: starter ? 60 : 0,
    turbineEngaged: starter,
    generatorEngaged: starter,
    scramActive: false,
    autoControlEnabled: false,
    emergencyReliefActive: false,

    actualThermalPct: starter ? 38 : 0,
    thermalMw: starter ? Math.round(spec.maxThermalMw * 0.38) : 0,
    coreTempC: starter ? 265 : 45,
    coreStressPct: 4,
    coolantFlowKgS: starter ? 1920 : 0,
    coolingEfficiencyPct: starter ? 86 : 100,
    steamPressureBar: starter ? spec.nominalPressureBar * 0.65 : 1,
    turbineRpm: starter ? 2550 : 0,
    turbineEfficiencyPct: starter ? 76 : 0,
    electricOutputMw: initOut,
    stabilityPct: 96,
    maintenanceHealthPct: 100,
    meltdownTimerSec: 0,
    status: starter ? 'running' : 'offline',
    upgradeLevel: 1,
    historyTemp: Array.from({ length: 24 }, () => (starter ? 265 : 45)),
    historyOutput: Array.from({ length: 24 }, () => initOut),

    coolingState: starter ? 'optimal' : 'offline',
    primaryLoopFlowKgS: starter ? 1920 : 0,
    primaryLoopTempC: starter ? 242 : 42,
    secondaryLoopPressureBar: starter ? spec.nominalPressureBar * 0.65 : 1,
    condenserTempC: starter ? 38 : 22,
    tertiaryTowerLoadPct: starter ? 34 : 0,
    reservoirIntakeTempC: 15,
    pumpCavitationPct: 0,
    coolingFaultMessage: null,

    crisisPhase: 1,
    crisisProgress: 0,
    crisisEtaSec: 0,
    crisisCause: null,
    emergencyCoolantSec: 0,
    emergencyCoolantCooldownSec: 0,

    destructionLevel: 0,
    rebuildStage: 'none',
    rebuildProgressPct: 0,
    rebuildActive: false,
    rebuildAutoChain: false,
    debrisClearedPct: 100,
  };
}

export function normalizeReactorInstance(raw: Partial<ReactorInstance>, fallbackIndex = 0): ReactorInstance {
  const typeId: ReactorTypeId = raw.typeId && REACTOR_SPECS[raw.typeId] ? raw.typeId : 'PWR';
  const base = createReactorInstance(
    typeId,
    typeof raw.padIndex === 'number' ? raw.padIndex : fallbackIndex,
    raw.uid || `reactor-${fallbackIndex + 1}`,
    false
  );
  const merged: ReactorInstance = {
    ...base,
    ...raw,
    typeId,
  };
  const isMelted = merged.status === 'melted';
  if (isMelted) {
    merged.crisisPhase = 5;
    merged.crisisProgress = 1;
    merged.destructionLevel = 1;
    if (merged.rebuildStage === 'none') {
      merged.debrisClearedPct = typeof raw.debrisClearedPct === 'number' ? raw.debrisClearedPct : 0;
    }
  } else {
    const progress = typeof raw.crisisProgress === 'number' ? Math.max(0, Math.min(0.999, raw.crisisProgress)) : 0;
    merged.crisisProgress = progress;
    merged.crisisPhase = raw.crisisPhase ?? phaseFromProgress(progress, false);
    merged.destructionLevel =
      typeof raw.destructionLevel === 'number'
        ? raw.destructionLevel
        : merged.crisisPhase === 4
          ? 0.52
          : merged.crisisPhase === 3
            ? 0.24
            : 0;
  }
  return merged;
}

export function normalizeSimulationState(raw: Partial<SimulationState>): SimulationState {
  const base = createInitialSimulationState();
  const reactors = Array.isArray(raw.reactors) && raw.reactors.length > 0
    ? raw.reactors.map((r, idx) => normalizeReactorInstance(r, idx))
    : base.reactors;
  const selectedExists = reactors.some((r) => r.uid === raw.selectedReactorUid);
  return {
    ...base,
    ...raw,
    upgrades: { ...base.upgrades, ...(raw.upgrades || {}) },
    research: {
      completed: Array.isArray(raw.research?.completed) ? raw.research.completed : base.research.completed,
      active: raw.research?.active ?? null,
    },
    unlockedReactors: Array.isArray(raw.unlockedReactors) && raw.unlockedReactors.length > 0
      ? raw.unlockedReactors
      : base.unlockedReactors,
    unlockedGauges: Array.isArray(raw.unlockedGauges) && raw.unlockedGauges.length > 0
      ? raw.unlockedGauges
      : base.unlockedGauges,
    activeEvents: Array.isArray(raw.activeEvents) ? raw.activeEvents : [],
    reactors,
    selectedReactorUid: selectedExists ? (raw.selectedReactorUid as string) : reactors[0].uid,
  };
}

export function createInitialSimulationState(): SimulationState {
  const starterGauges: GaugeId[] = ALL_GAUGE_IDS.filter((id) => GAUGE_SPECS[id].starterUnlocked);
  const firstReactor = createReactorInstance('PWR', 0, 'reactor-1', true);

  return {
    cash: 95000,
    totalRevenue: 0,
    totalExpenses: 0,
    netRatePerSec: 0,
    totalElectricMw: firstReactor.electricOutputMw,
    gridCapacityMw: 450,
    totalMwhSold: 0,
    marketPricePerMwh: 88,
    timeOfDayHours: 9.5,
    dayCount: 1,
    simElapsedSec: 0,
    timeSpeed: 1,
    weather: 'clear',
    unlockedReactors: ['PWR'],
    unlockedGauges: starterGauges,
    upgrades: {
      coolingPumps: 1,
      coolingTowers: 1,
      steamTurbines: 1,
      generators: 1,
      powerGrid: 1,
      controlCenter: 1,
      autoCoolant: 0,
      autoScram: 0,
    },
    research: {
      completed: [],
      active: null,
    },
    reactors: [firstReactor],
    selectedReactorUid: firstReactor.uid,
    activeEvents: [],
    eventCooldownSec: 45,
    meltdownCount: 0,
    lastWarningBanner: null,
  };
}

export function computeMarketPrice(
  timeOfDayHours: number,
  weather: WeatherMode,
  gridLevel: number,
  events: PlantEvent[],
  hasHvGridTech = false
): number {
  const morningPeak = Math.exp(-Math.pow((timeOfDayHours - 9.5) / 3.2, 2)) * 24;
  const eveningPeak = Math.exp(-Math.pow((timeOfDayHours - 19.0) / 3.0, 2)) * 34;
  const basePrice = 64 + morningPeak + eveningPeak;
  const weatherMod = weather === 'snow' ? 1.18 : weather === 'rain' ? 1.05 : weather === 'fog' ? 1.03 : 1.0;
  const gridContractBonus = (1 + (gridLevel - 1) * 0.05) * (hasHvGridTech ? 1.1 : 1.0);
  let eventMod = 1.0;
  for (const ev of events) {
    if (ev.priceMultiplier) eventMod *= ev.priceMultiplier;
  }
  return Math.round(basePrice * weatherMod * gridContractBonus * eventMod);
}

export function getWeatherCoolingFactor(weather: WeatherMode): number {
  switch (weather) {
    case 'snow':
      return 1.12;
    case 'rain':
      return 1.06;
    case 'fog':
      return 0.96;
    case 'clear':
    default:
      return 1.0;
  }
}

function getReservoirIntakeTemp(weather: WeatherMode, timeOfDayHours: number): number {
  const base = weather === 'snow' ? 7 : weather === 'rain' ? 12 : weather === 'fog' ? 17 : 15;
  const solarCycle = Math.sin(((timeOfDayHours - 6) / 24) * Math.PI * 2) * 2.2;
  return Math.round((base + Math.max(-2, solarCycle)) * 10) / 10;
}

export function stepSimulation(state: SimulationState, rawDtSec: number): SimulationState {
  if (state.timeSpeed === 0 || rawDtSec <= 0) {
    return state;
  }
  const dt = Math.min(rawDtSec, 0.25) * state.timeSpeed;
  const nextTimeHours = (state.timeOfDayHours + dt * 0.06) % 24;
  const nextDayCount = state.timeOfDayHours + dt * 0.06 >= 24 ? state.dayCount + 1 : state.dayCount;

  // Update active events
  const remainingEvents: PlantEvent[] = [];
  for (const ev of state.activeEvents) {
    if (ev.remainingSec - dt > 0) {
      remainingEvents.push({ ...ev, remainingSec: ev.remainingSec - dt });
    }
  }

  // Advance Research Institute active project
  let nextResearch = state.research;
  let nextUnlockedReactors = state.unlockedReactors;
  if (state.research.active) {
    const active = state.research.active;
    const nextElapsed = active.elapsedSec + dt;
    if (nextElapsed >= active.totalSec) {
      const completedId = active.techId;
      const completedSpec = RESEARCH_TECHS[completedId];
      const nextCompleted = state.research.completed.includes(completedId)
        ? state.research.completed
        : [...state.research.completed, completedId];
      nextResearch = { completed: nextCompleted, active: null };

      const unlockedType = (Object.keys(REACTOR_SPECS) as ReactorTypeId[]).find(
        (rt) => REACTOR_SPECS[rt].requiredTech === completedId
      );
      if (unlockedType && !nextUnlockedReactors.includes(unlockedType)) {
        nextUnlockedReactors = [...nextUnlockedReactors, unlockedType];
      }

      remainingEvents.push({
        id: `res-${completedId}-${Math.round(state.simElapsedSec)}`,
        title: 'Forschung abgeschlossen',
        message: `${completedSpec.name}: ${completedSpec.effectSummary}`,
        severity: 'info',
        remainingSec: 12,
      });
    } else {
      nextResearch = {
        ...state.research,
        active: { ...active, elapsedSec: nextElapsed },
      };
    }
  }

  let eventCooldown = state.eventCooldownSec - dt;
  if (eventCooldown <= 0) {
    eventCooldown = 55 + ((Math.floor(state.simElapsedSec) * 17) % 35);
    const activeReactor = state.reactors.find((r) => r.status === 'running' || r.status === 'warning');
    if (activeReactor && remainingEvents.length < 2) {
      const roll = Math.floor(state.simElapsedSec * 13) % 4;
      if (roll === 0) {
        remainingEvents.push({
          id: `ev-${Math.round(state.simElapsedSec)}`,
          title: 'Netz-Spitzenlast',
          message: 'Hohe Industrienachfrage treibt den Strompreis um +35%.',
          severity: 'info',
          remainingSec: 28,
          priceMultiplier: 1.35,
        });
      } else if (roll === 1) {
        remainingEvents.push({
          id: `ev-${Math.round(state.simElapsedSec)}`,
          title: 'Kühlwasser-Kavitation',
          message: `Pumpenleistung an ${activeReactor.name} vorübergehend um 25% reduziert.`,
          severity: 'warning',
          remainingSec: 22,
          coolingPenalty: 0.75,
          affectedReactorUid: activeReactor.uid,
        });
      } else if (roll === 2) {
        remainingEvents.push({
          id: `ev-${Math.round(state.simElapsedSec)}`,
          title: 'Kältewelle im Verbundnetz',
          message: 'Heizbedarf erhöht Strompreis um +22%.',
          severity: 'info',
          remainingSec: 32,
          priceMultiplier: 1.22,
        });
      }
    }
  }

  const completedTechs = nextResearch.completed;
  const hasHydroTech = completedTechs.includes('tech_hydro_pumps');
  const hasTowerTech = completedTechs.includes('tech_hyper_towers');
  const hasSuperheatTech = completedTechs.includes('tech_superheat_turbines');
  const hasHvGridTech = completedTechs.includes('tech_hv_grid');

  const marketPrice = computeMarketPrice(
    nextTimeHours,
    state.weather,
    state.upgrades.powerGrid,
    remainingEvents,
    hasHvGridTech
  );
  const gridCapacityMw = 450 + (state.upgrades.powerGrid - 1) * 450;
  const weatherCool = getWeatherCoolingFactor(state.weather);
  const reservoirIntakeTempC = getReservoirIntakeTemp(state.weather, nextTimeHours);

  const activeCount = Math.max(1, state.reactors.filter((r) => r.status !== 'melted').length);
  const pumpResearchMult = hasHydroTech ? 1.12 : 1.0;
  const towerResearchMult = hasTowerTech ? 1.15 : 1.0;
  const pumpCap = (1 + (state.upgrades.coolingPumps - 1) * 0.35) * pumpResearchMult;
  const towerCap = (1 + (state.upgrades.coolingTowers - 1) * 0.4) * towerResearchMult * weatherCool;
  const totalCoolingCap = pumpCap * towerCap;
  const perReactorCoolingCap = totalCoolingCap / Math.max(1, Math.sqrt(activeCount));
  const turbineTechBonus = (1 + (state.upgrades.steamTurbines - 1) * 0.14) * (hasSuperheatTech ? 1.06 : 1.0);
  const generatorTechBonus = 1 + (state.upgrades.generators - 1) * 0.25;
  const controlWearReduction = Math.max(0.45, 1 - (state.upgrades.controlCenter - 1) * 0.12);

  let totalElectricMw = 0;
  let totalFuelAndOpCostPerSec = 0;
  let meltdownCountDelta = 0;
  let meltdownPenaltyCash = 0;
  let warningBanner: string | null = null;
  let currentCash = state.cash;
  let extraExpenses = 0;

  const updatedReactors: ReactorInstance[] = state.reactors.map((r) => {
    const spec = REACTOR_SPECS[r.typeId];

    // Melted reactor & staged visible reconstruction progression
    if (r.status === 'melted') {
      let rebuildStage = r.rebuildStage;
      let rebuildProgressPct = r.rebuildProgressPct;
      let rebuildActive = r.rebuildActive;
      let rebuildAutoChain = r.rebuildAutoChain;
      let debrisClearedPct = r.debrisClearedPct;

      if (rebuildActive && rebuildStage !== 'none') {
        const meta = REBUILD_STAGE_META[rebuildStage];
        rebuildProgressPct = Math.min(100, rebuildProgressPct + (100 / meta.durationSec) * dt);

        if (rebuildStage === 'clear_debris') {
          debrisClearedPct = Math.max(debrisClearedPct, rebuildProgressPct);
        } else if (rebuildStage === 'structure' || rebuildStage === 'machinery') {
          debrisClearedPct = 100;
        }

        if (rebuildProgressPct >= 100) {
          const nextStage = getNextRebuildStage(rebuildStage);
          if (nextStage === null) {
            // Machinery stage finished -> reactor building & systems fully restored!
            const restored = createReactorInstance(r.typeId, r.padIndex, r.uid, false);
            restored.upgradeLevel = r.upgradeLevel;
            restored.reservoirIntakeTempC = reservoirIntakeTempC;
            remainingEvents.push({
              id: `rebuilt-${r.uid}-${Math.round(state.simElapsedSec)}`,
              title: 'Wiederaufbau abgeschlossen',
              message: `${r.name} wurde vollständig neu errichtet und ist wieder einsatzbereit.`,
              severity: 'info',
              remainingSec: 12,
            });
            return restored;
          } else if (rebuildAutoChain) {
            const nextCost = getRebuildStageCost(spec, nextStage);
            if (currentCash >= nextCost) {
              currentCash -= nextCost;
              extraExpenses += nextCost;
              rebuildStage = nextStage;
              rebuildProgressPct = 0;
            } else {
              rebuildStage = nextStage;
              rebuildProgressPct = 0;
              rebuildActive = false;
              rebuildAutoChain = false;
              warningBanner = `Wiederaufbau pausiert (${r.name}): $${nextCost.toLocaleString()} für ${REBUILD_STAGE_META[nextStage].title} benötigt.`;
            }
          } else {
            rebuildStage = nextStage;
            rebuildProgressPct = 0;
            rebuildActive = false;
          }
        }
      }

      return {
        ...r,
        thermalMw: 0,
        electricOutputMw: 0,
        turbineRpm: Math.max(0, r.turbineRpm - 550 * dt),
        coreTempC: Math.max(110, r.coreTempC - 10 * dt),
        steamPressureBar: Math.max(1, r.steamPressureBar - 12 * dt),
        primaryLoopFlowKgS: 0,
        coolantFlowKgS: 0,
        coolingEfficiencyPct: 0,
        coolingState: 'offline',
        primaryLoopTempC: Math.max(45, r.primaryLoopTempC - 8 * dt),
        secondaryLoopPressureBar: Math.max(1, r.steamPressureBar - 12 * dt),
        condenserTempC: Math.max(24, r.condenserTempC - 6 * dt),
        tertiaryTowerLoadPct: 0,
        reservoirIntakeTempC,
        pumpCavitationPct: 0,
        crisisPhase: 5,
        crisisProgress: 1,
        crisisEtaSec: 0,
        destructionLevel: rebuildStage === 'structure' || rebuildStage === 'machinery' ? 0.1 : 1,
        rebuildStage,
        rebuildProgressPct,
        rebuildActive,
        rebuildAutoChain,
        debrisClearedPct,
      };
    }

    let pumpSpeedPct = r.pumpSpeedPct;
    let steamValvePct = r.steamValvePct;
    let scramActive = r.scramActive;
    let emergencyReliefActive = r.emergencyReliefActive;
    const emergencyCoolantSec = Math.max(0, r.emergencyCoolantSec - dt);
    const emergencyCoolantCooldownSec = Math.max(0, r.emergencyCoolantCooldownSec - dt);

    if (r.autoControlEnabled && state.upgrades.autoCoolant > 0 && !scramActive) {
      const desiredCooling = Math.min(100, Math.max(30, r.powerTargetPct * 1.08));
      pumpSpeedPct = pumpSpeedPct + (desiredCooling - pumpSpeedPct) * Math.min(1, dt * 2.5);
      const desiredValve = Math.min(100, Math.max(18, r.powerTargetPct * 0.96));
      steamValvePct = steamValvePct + (desiredValve - steamValvePct) * Math.min(1, dt * 2.5);
    }
    if (r.autoControlEnabled && state.upgrades.autoScram > 0 && (r.coreTempC >= spec.criticalTempC || r.crisisPhase >= 4)) {
      scramActive = true;
    }

    const reactorScale = 1 + (r.upgradeLevel - 1) * 0.22;
    const effectivePowerTarget = scramActive || emergencyCoolantSec > 0 ? 0 : r.powerTargetPct;

    let eventCoolingPenalty = 1.0;
    let hasCavitationEvent = false;
    for (const ev of remainingEvents) {
      if (ev.coolingPenalty && (!ev.affectedReactorUid || ev.affectedReactorUid === r.uid)) {
        eventCoolingPenalty *= ev.coolingPenalty;
        hasCavitationEvent = true;
      }
    }

    // Multi-loop cooling calculations
    const wearCoolPenalty = 0.58 + 0.42 * (r.maintenanceHealthPct / 100);
    // Cavitation arises from worn pumps at high speed, boiling inlet temp, or active cavitation event
    const highSpeedWearCav =
      r.pumpActive && pumpSpeedPct > 72 && r.maintenanceHealthPct < 68
        ? ((pumpSpeedPct - 72) / 28) * ((68 - r.maintenanceHealthPct) / 68) * 42
        : 0;
    const boilingCav = r.coreTempC > spec.criticalTempC && r.pumpActive ? ((r.coreTempC - spec.criticalTempC) / 220) * 35 : 0;
    const eventCav = hasCavitationEvent ? 36 : 0;
    const targetCavitation = hasHydroTech
      ? Math.min(55, (highSpeedWearCav + boilingCav) * 0.55 + eventCav * 0.7)
      : Math.min(85, highSpeedWearCav + boilingCav + eventCav);
    const pumpCavitationPct = Math.round(
      Math.max(0, Math.min(95, r.pumpCavitationPct + (targetCavitation - r.pumpCavitationPct) * Math.min(1, dt * 1.4)))
    );

    const cavitationFlowPenalty = 1 - (pumpCavitationPct / 100) * 0.45;
    const emergencyBoostFlow = emergencyCoolantSec > 0 ? 0.95 : 0;
    const basePumpFactor = r.pumpActive
      ? (pumpSpeedPct / 100) * perReactorCoolingCap * eventCoolingPenalty * cavitationFlowPenalty
      : 0.03;
    const pumpFactor = basePumpFactor + emergencyBoostFlow;

    const primaryLoopFlowKgS = Math.round(3200 * pumpFactor * wearCoolPenalty);
    const coolantFlowKgS = primaryLoopFlowKgS;

    const coolingRequired = Math.max(0.1, (r.actualThermalPct / 100) * spec.coolingDemandFactor * reactorScale);
    const coolingRatio = pumpFactor / coolingRequired;
    const coolingEfficiencyPct = Math.round(Math.max(0, Math.min(100, coolingRatio * 74)));

    // Reactivity & thermal inertia (gradual thermal ramp)
    let voidReactivityBoost = 0;
    if (spec.voidSensitivity > 0 && effectivePowerTarget > 5 && coolingRatio < 0.72 && emergencyCoolantSec <= 0) {
      voidReactivityBoost = (0.72 - coolingRatio) * spec.voidSensitivity * 55;
    }

    const targetThermalWithVoid = Math.min(130, effectivePowerTarget + voidReactivityBoost);
    const thermalRate = (scramActive || emergencyCoolantSec > 0 ? 3.2 : 1.15) / spec.thermalInertia;
    const actualThermalPct =
      r.actualThermalPct + (targetThermalWithVoid - r.actualThermalPct) * Math.min(1, dt * thermalRate);
    const thermalMw = Math.round(spec.maxThermalMw * reactorScale * (actualThermalPct / 100));

    // Core & Loop temperatures
    const powerFrac = actualThermalPct / 100;
    const heatedBase =
      actualThermalPct > 0.5
        ? 42 + (spec.nominalTempC - 42) * Math.pow(Math.max(0.05, powerFrac) / 0.7, 0.32)
        : 42;
    const coolingMismatchTemp =
      coolingRatio < 1.0
        ? (1.0 - coolingRatio) * spec.nominalTempC * 1.42
        : -Math.min(0.16, (coolingRatio - 1.0) * 0.065) * spec.nominalTempC;
    const valveBackpressureHeat =
      actualThermalPct > 5 && steamValvePct < 25 && !emergencyReliefActive ? (25 - steamValvePct) * 2.1 : 0;
    const overheatingDrive =
      pumpFactor < 0.25 && actualThermalPct > 18 ? actualThermalPct * 8.2 : 0;
    const reliefCoolingOffset = emergencyReliefActive ? -35 : 0;
    const eccCoolingOffset = emergencyCoolantSec > 0 ? -240 : 0;

    const targetTemp = Math.max(
      40,
      heatedBase +
        coolingMismatchTemp / wearCoolPenalty +
        valveBackpressureHeat +
        overheatingDrive +
        reliefCoolingOffset +
        eccCoolingOffset
    );
    const tempResponse = (emergencyCoolantSec > 0 ? 0.95 : 0.36) / spec.thermalInertia;
    const coreTempC = Math.max(35, r.coreTempC + (targetTemp - r.coreTempC) * Math.min(1, dt * tempResponse));

    const targetPrimaryTemp = Math.max(reservoirIntakeTempC + 6, coreTempC * 0.86 - (pumpFactor > 0.5 ? 24 : 0));
    const primaryLoopTempC = Math.round(r.primaryLoopTempC + (targetPrimaryTemp - r.primaryLoopTempC) * Math.min(1, dt * 0.9));

    // Secondary & Tertiary loops
    const pressureGeneration =
      (coreTempC / spec.nominalTempC) * spec.nominalPressureBar * (0.45 + 0.55 * powerFrac);
    const valveRelief = 0.48 + (steamValvePct / 100) * 0.52 + (emergencyReliefActive ? 0.42 : 0);
    const targetPressure = Math.max(1, pressureGeneration / valveRelief);
    const steamPressureBar = Math.max(1, r.steamPressureBar + (targetPressure - r.steamPressureBar) * Math.min(1, dt * 1.35));
    const secondaryLoopPressureBar = Math.round(steamPressureBar * 10) / 10;

    const heatRejectionDemand = (thermalMw / Math.max(1, spec.maxThermalMw)) * (0.65 + (100 - steamValvePct) * 0.003);
    const tertiaryTowerLoadPct = Math.round(
      Math.max(0, Math.min(135, (heatRejectionDemand / Math.max(0.5, towerCap / Math.max(1, Math.sqrt(activeCount)))) * 72))
    );
    const targetCondenserTemp =
      reservoirIntakeTempC + 10 + (tertiaryTowerLoadPct / 100) * 32 + (emergencyReliefActive ? -6 : 0);
    const condenserTempC = Math.round(
      Math.max(reservoirIntakeTempC + 2, r.condenserTempC + (targetCondenserTemp - r.condenserTempC) * Math.min(1, dt * 0.8))
    );

    // Multi-loop cooling state classification
    let coolingState: CoolingState = 'optimal';
    let coolingFaultMessage: string | null = null;
    if (!r.pumpActive && emergencyCoolantSec <= 0 && actualThermalPct < 2) {
      coolingState = 'offline';
    } else if ((!r.pumpActive && emergencyCoolantSec <= 0 && actualThermalPct >= 10) || coolingRatio < 0.35) {
      coolingState = 'critical_loss';
      coolingFaultMessage = !r.pumpActive
        ? 'Primärpumpen abgeschaltet — akuter Kühlmittelverlust!'
        : 'Primärdurchfluss kritisch unter Kernlast!';
    } else if (pumpCavitationPct >= 28 || hasCavitationEvent) {
      coolingState = 'cavitation';
      coolingFaultMessage = `Pumpenkavitation (${pumpCavitationPct}%) mindert Durchfluss.`;
    } else if (coolingRatio < 0.72 || wearCoolPenalty < 0.78) {
      coolingState = 'degraded';
      coolingFaultMessage =
        wearCoolPenalty < 0.78 ? 'Pumpenverschleiß reduziert Wärmetausch.' : 'Kühlleistung reicht für Vollast nicht aus.';
    } else if (tertiaryTowerLoadPct > 88 || condenserTempC > 52) {
      coolingState = 'strained';
      coolingFaultMessage = 'Kühltürme & Kondensator stark ausgelastet.';
    } else {
      coolingState = 'optimal';
    }

    // Turbine & generator
    const condenserPenalty = condenserTempC > 48 ? Math.max(0.75, 1 - (condenserTempC - 48) * 0.008) : 1.0;
    const steamEnergyFactor = Math.min(
      1.2,
      (steamPressureBar / spec.nominalPressureBar) * Math.pow(Math.max(0, steamValvePct) / 100, 0.45)
    );
    const targetRpm =
      r.turbineEngaged && steamValvePct > 2 ? Math.min(3600, 3000 * Math.pow(steamEnergyFactor, 0.28)) : 0;
    const turbineRpm = r.turbineRpm + (targetRpm - r.turbineRpm) * Math.min(1, dt * 1.8);
    const rpmMatch = turbineRpm > 800 ? Math.max(0.25, 1 - Math.abs(turbineRpm - 3000) / 3500) : 0;
    const turbineEfficiencyPct = r.turbineEngaged
      ? Math.round(
          Math.min(
            100,
            spec.baseEfficiency *
              240 *
              turbineTechBonus *
              rpmMatch *
              condenserPenalty *
              (0.65 + 0.35 * (r.maintenanceHealthPct / 100))
          )
        )
      : 0;

    const maxGenMw = spec.maxThermalMw * spec.baseEfficiency * reactorScale * generatorTechBonus * 1.25;
    const reliefOutputPenalty = emergencyReliefActive ? 0.92 : 1.0;
    const rawElectricMw =
      r.turbineEngaged && r.generatorEngaged && turbineRpm > 900
        ? thermalMw *
          spec.baseEfficiency *
          turbineTechBonus *
          rpmMatch *
          condenserPenalty *
          reliefOutputPenalty *
          (steamValvePct / 100) *
          (0.7 + 0.3 * (r.maintenanceHealthPct / 100))
        : 0;
    const electricOutputMw = Math.round(Math.min(maxGenMw, rawElectricMw));
    totalElectricMw += electricOutputMw;

    // Stress, stability & maintenance wear
    const tempExcess = Math.max(0, (coreTempC - spec.warningTempC) / Math.max(1, spec.meltdownTempC - spec.warningTempC));
    const pressureExcess = Math.max(0, (steamPressureBar - spec.maxPressureBar) / spec.maxPressureBar);
    const targetStress = Math.min(
      100,
      4 + tempExcess * 75 + pressureExcess * 45 + (100 - r.maintenanceHealthPct) * 0.25
    );
    const coreStressPct = Math.max(0, Math.min(100, r.coreStressPct + (targetStress - r.coreStressPct) * Math.min(1, dt * 0.7)));

    const targetStability = Math.max(
      0,
      Math.min(100, 100 - tempExcess * 55 - pressureExcess * 35 - (voidReactivityBoost > 5 ? voidReactivityBoost * 1.1 : 0))
    );
    const stabilityPct = Math.max(0, Math.min(100, r.stabilityPct + (targetStability - r.stabilityPct) * Math.min(1, dt * 0.9)));

    const stressWearMultiplier = 1 + (coreStressPct / 100) * 2.2;
    const wearDelta =
      (actualThermalPct > 1
        ? spec.maintenanceWearRate * (0.3 + actualThermalPct / 100) * stressWearMultiplier * controlWearReduction
        : 0.002) * dt;
    const maintenanceHealthPct = Math.max(5, r.maintenanceHealthPct - wearDelta);

    // 5-Stage Progressive Crisis Calculation (slow, dynamic, avertable)
    const coolingDeficit = actualThermalPct > 12 && coolingRatio < 0.72 ? (0.72 - coolingRatio) / 0.72 : 0;
    const hasSevereCondition =
      coreTempC >= spec.criticalTempC ||
      tempExcess >= 0.45 ||
      pressureExcess >= 0.18 ||
      coolingDeficit >= 0.55;
    const hasMinorWarningCondition =
      coreTempC >= spec.warningTempC ||
      pressureExcess >= 0.05 ||
      coolingDeficit >= 0.22 ||
      coreStressPct >= 62;

    let crisisProgress = r.crisisProgress;
    let crisisRate = 0;

    if (emergencyCoolantSec > 0) {
      // Active emergency boron / ECC injection rapidly arrests crisis progression
      crisisRate = -0.15;
    } else if (scramActive && coreTempC < spec.criticalTempC && pressureExcess < 0.15) {
      // SCRAM inserted and peak heat dropping -> steady recovery
      crisisRate = -0.085;
    } else if (hasSevereCondition) {
      const severity = Math.min(1.45, tempExcess * 0.56 + pressureExcess * 0.26 + coolingDeficit * 0.48);
      const inertiaFactor =
        spec.thermalInertia *
        (1 + (r.upgradeLevel - 1) * 0.2) *
        (1 + Math.max(0, state.upgrades.controlCenter - 1) * 0.06);
      const scramBrake = scramActive ? 0.35 : 1.0;
      const reliefBrake = emergencyReliefActive && pressureExcess > 0.05 ? 0.8 : 1.0;
      crisisRate = ((0.011 + severity * 0.032) * scramBrake * reliefBrake) / inertiaFactor;
    } else if (hasMinorWarningCondition) {
      // Minor mistakes stay in Phase 2 (<= 0.26) or low Phase 3 (<= 0.38) instead of instantly destroying the plant
      const minorCap = coreTempC >= spec.warningTempC + 75 ? 0.44 : 0.26;
      if (crisisProgress < minorCap) {
        crisisRate = 0.016 / spec.thermalInertia;
      } else {
        crisisRate = -0.025;
      }
    } else {
      crisisRate = -0.055;
    }

    crisisProgress = Math.max(0, Math.min(1, crisisProgress + crisisRate * dt));
    const isMelted = crisisProgress >= 1;
    const crisisPhase = phaseFromProgress(crisisProgress, isMelted);
    const crisisEtaSec =
      crisisRate > 0.001 && !isMelted ? Math.min(999, Math.round((1 - crisisProgress) / crisisRate)) : 0;

    // Cause diagnostics
    let crisisCause: string | null = null;
    if (crisisPhase >= 2) {
      if (voidReactivityBoost > 6) {
        crisisCause = 'Positiver Void-Reaktivitätssprung durch Dampfblasenbildung';
      } else if (!r.pumpActive || coolingDeficit >= 0.5) {
        crisisCause = 'Primärkühlmittelverlust — Pumpenleistung unzureichend';
      } else if (pressureExcess >= 0.1) {
        crisisCause = 'Dampfüberdruck im Sekundärkreislauf (Ventil / Entlastung)';
      } else if (pumpCavitationPct >= 30) {
        crisisCause = 'Starke Pumpenkavitation reduziert Wärmeabfuhr';
      } else {
        crisisCause = 'Thermische Überlastung des Reaktorkerns';
      }
    }

    let destructionLevel = r.destructionLevel;
    if (isMelted) {
      destructionLevel = 1.0;
    } else if (crisisPhase === 4) {
      destructionLevel = Math.max(destructionLevel * 0.99, 0.52);
    } else if (crisisPhase === 3) {
      destructionLevel = Math.max(destructionLevel * 0.98, 0.24);
    } else {
      destructionLevel = Math.max(0, destructionLevel - dt * 0.08);
    }

    let status: ReactorStatus = scramActive
      ? 'scram'
      : actualThermalPct > 1.5 || r.powerTargetPct > 0
        ? 'running'
        : 'offline';

    if (isMelted) {
      status = 'melted';
      meltdownCountDelta += 1;
      meltdownPenaltyCash += 35000;
      warningBanner = `KATASTROPHE (Phase 5) in ${r.name}! Reaktorgebäude zerstört — 4-Phasen-Wiederaufbau erforderlich!`;
    } else if (crisisPhase === 4) {
      status = 'critical';
      warningBanner = `PHASE 4 KRITISCH in ${r.name} (${Math.round(coreTempC)}°C, ETA ${crisisEtaSec}s)! SCRAM, Notkühlung oder Dampf-Ablass aktivieren!`;
    } else if (crisisPhase === 3) {
      status = 'warning';
      if (!warningBanner) {
        warningBanner = `PHASE 3 STÖRUNG in ${r.name}: ${crisisCause ?? 'Überhitzung'} (${Math.round(coreTempC)}°C).`;
      }
    } else if (crisisPhase === 2) {
      status = scramActive ? 'scram' : 'warning';
      if (!warningBanner) {
        warningBanner = `PHASE 2 WARNUNG (${r.name}): ${crisisCause ?? 'Thermische Last erhöht'} (${Math.round(coreTempC)}°C).`;
      }
    } else if (coolingFaultMessage && !warningBanner && actualThermalPct > 10) {
      warningBanner = `${r.name}: ${coolingFaultMessage}`;
    }

    const fuelCostSec =
      (thermalMw * spec.fuelCostPerMwh) / 3600 +
      (r.pumpActive ? 3.5 : 0) +
      (emergencyCoolantSec > 0 ? 18 : 0) +
      4.0 * controlWearReduction;
    totalFuelAndOpCostPerSec += fuelCostSec;

    const shouldSample = Math.floor(state.simElapsedSec * 2) !== Math.floor((state.simElapsedSec + dt) * 2);
    const historyTemp = shouldSample ? [...r.historyTemp.slice(1), Math.round(coreTempC)] : r.historyTemp;
    const historyOutput = shouldSample ? [...r.historyOutput.slice(1), electricOutputMw] : r.historyOutput;

    return {
      ...r,
      pumpSpeedPct,
      steamValvePct,
      scramActive,
      emergencyReliefActive,
      actualThermalPct,
      thermalMw,
      coreTempC,
      coreStressPct,
      coolantFlowKgS,
      coolingEfficiencyPct,
      steamPressureBar,
      turbineRpm,
      turbineEfficiencyPct,
      electricOutputMw,
      stabilityPct,
      maintenanceHealthPct,
      meltdownTimerSec: isMelted ? 40 : Math.round(crisisProgress * 400) / 10,
      status,
      historyTemp,
      historyOutput,
      coolingState,
      primaryLoopFlowKgS,
      primaryLoopTempC,
      secondaryLoopPressureBar,
      condenserTempC,
      tertiaryTowerLoadPct,
      reservoirIntakeTempC,
      pumpCavitationPct,
      coolingFaultMessage,
      crisisPhase,
      crisisProgress,
      crisisEtaSec,
      crisisCause,
      emergencyCoolantSec,
      emergencyCoolantCooldownSec,
      destructionLevel,
      rebuildStage: isMelted ? 'none' : r.rebuildStage,
      rebuildProgressPct: isMelted ? 0 : r.rebuildProgressPct,
      rebuildActive: isMelted ? false : r.rebuildActive,
      rebuildAutoChain: isMelted ? false : r.rebuildAutoChain,
      debrisClearedPct: isMelted ? 0 : 100,
    };
  });

  const exportedMw = Math.min(totalElectricMw, gridCapacityMw);
  const revenuePerSec = (exportedMw / 100) * marketPrice * 0.55;
  const netRatePerSec = revenuePerSec - totalFuelAndOpCostPerSec;

  const cashDelta = netRatePerSec * dt - meltdownPenaltyCash;
  const totalMwhDelta = (exportedMw * dt) / 60;

  return {
    ...state,
    cash: Math.max(0, currentCash + cashDelta),
    totalRevenue: state.totalRevenue + revenuePerSec * dt,
    totalExpenses: state.totalExpenses + totalFuelAndOpCostPerSec * dt + meltdownPenaltyCash + extraExpenses,
    netRatePerSec,
    totalElectricMw: exportedMw,
    gridCapacityMw,
    totalMwhSold: state.totalMwhSold + totalMwhDelta,
    marketPricePerMwh: marketPrice,
    timeOfDayHours: nextTimeHours,
    dayCount: nextDayCount,
    simElapsedSec: state.simElapsedSec + dt,
    unlockedReactors: nextUnlockedReactors,
    research: nextResearch,
    reactors: updatedReactors,
    activeEvents: remainingEvents,
    eventCooldownSec: eventCooldown,
    meltdownCount: state.meltdownCount + meltdownCountDelta,
    lastWarningBanner: warningBanner,
  };
}

export function updateReactorControls(
  state: SimulationState,
  reactorUid: string,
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
): SimulationState {
  return {
    ...state,
    reactors: state.reactors.map((r) => {
      if (r.uid !== reactorUid || r.status === 'melted') return r;
      const nextPower =
        patch.powerTargetPct !== undefined ? Math.max(0, Math.min(100, patch.powerTargetPct)) : r.powerTargetPct;
      const nextPumpSpeed =
        patch.pumpSpeedPct !== undefined ? Math.max(0, Math.min(100, patch.pumpSpeedPct)) : r.pumpSpeedPct;
      const nextValve =
        patch.steamValvePct !== undefined ? Math.max(0, Math.min(100, patch.steamValvePct)) : r.steamValvePct;
      return {
        ...r,
        ...patch,
        powerTargetPct: patch.scramActive ? 0 : nextPower,
        pumpSpeedPct: nextPumpSpeed,
        steamValvePct: nextValve,
      };
    }),
  };
}

export function activateEmergencyCooling(state: SimulationState, reactorUid: string): SimulationState {
  const target = state.reactors.find((r) => r.uid === reactorUid);
  if (!target || target.status === 'melted') return state;
  if (target.emergencyCoolantSec > 0 || target.emergencyCoolantCooldownSec > 0) return state;

  const activationFee = Math.min(state.cash, 1500);
  return {
    ...state,
    cash: state.cash - activationFee,
    totalExpenses: state.totalExpenses + activationFee,
    reactors: state.reactors.map((r) =>
      r.uid === reactorUid
        ? {
            ...r,
            emergencyCoolantSec: 14,
            emergencyCoolantCooldownSec: 32,
            scramActive: true,
            powerTargetPct: 0,
            pumpActive: true,
            pumpSpeedPct: Math.max(r.pumpSpeedPct, 90),
          }
        : r
    ),
  };
}

export function startRebuildStage(
  state: SimulationState,
  reactorUid: string,
  autoChain = false
): SimulationState {
  const target = state.reactors.find((r) => r.uid === reactorUid);
  if (!target || target.status !== 'melted') return state;
  if (target.rebuildActive) {
    return autoChain === target.rebuildAutoChain
      ? state
      : {
          ...state,
          reactors: state.reactors.map((r) =>
            r.uid === reactorUid ? { ...r, rebuildAutoChain: autoChain } : r
          ),
        };
  }

  const stageToRun: Exclude<RebuildStage, 'none'> =
    target.rebuildStage === 'none' ? 'demolish' : target.rebuildStage;
  const spec = REACTOR_SPECS[target.typeId];
  const stageCost = target.rebuildProgressPct > 0 ? 0 : getRebuildStageCost(spec, stageToRun);
  if (state.cash < stageCost) return state;

  return {
    ...state,
    cash: state.cash - stageCost,
    totalExpenses: state.totalExpenses + stageCost,
    reactors: state.reactors.map((r) =>
      r.uid === reactorUid
        ? {
            ...r,
            rebuildStage: stageToRun,
            rebuildActive: true,
            rebuildAutoChain: autoChain,
          }
        : r
    ),
  };
}

export function canStartResearch(state: SimulationState, techId: ResearchTechId): boolean {
  const spec = RESEARCH_TECHS[techId];
  if (!spec) return false;
  if (state.research.active !== null) return false;
  if (state.research.completed.includes(techId)) return false;
  if (state.cash < spec.cost) return false;
  return spec.prerequisites.every((p) => state.research.completed.includes(p));
}

export function startResearch(state: SimulationState, techId: ResearchTechId): SimulationState {
  if (!canStartResearch(state, techId)) return state;
  const spec = RESEARCH_TECHS[techId];
  return {
    ...state,
    cash: state.cash - spec.cost,
    totalExpenses: state.totalExpenses + spec.cost,
    research: {
      ...state.research,
      active: {
        techId,
        elapsedSec: 0,
        totalSec: spec.durationSec,
      },
    },
  };
}

export function isGaugeTechLocked(state: SimulationState, gaugeId: GaugeId): boolean {
  const spec = GAUGE_SPECS[gaugeId];
  if (!spec.requiresScadaTech) return false;
  return !state.research.completed.includes('tech_scada_telemetry');
}

export function buyGauge(state: SimulationState, gaugeId: GaugeId): SimulationState {
  if (state.unlockedGauges.includes(gaugeId)) return state;
  if (isGaugeTechLocked(state, gaugeId)) return state;
  const spec = GAUGE_SPECS[gaugeId];
  if (!spec || state.cash < spec.cost) return state;
  return {
    ...state,
    cash: state.cash - spec.cost,
    unlockedGauges: [...state.unlockedGauges, gaugeId],
  };
}

export function isUpgradeTechLocked(state: SimulationState, upgradeId: UpgradeKey): boolean {
  const spec = UPGRADE_SPECS.find((u) => u.id === upgradeId);
  if (!spec || !spec.requiredTech) return false;
  const currentLevel = state.upgrades[upgradeId];
  const gateLevel = spec.techGateFromLevel ?? 99;
  if (currentLevel < gateLevel) return false;
  return !state.research.completed.includes(spec.requiredTech);
}

export function buyPlantUpgrade(state: SimulationState, upgradeId: UpgradeKey): SimulationState {
  const spec = UPGRADE_SPECS.find((u) => u.id === upgradeId);
  if (!spec) return state;
  const currentLevel = state.upgrades[upgradeId];
  if (currentLevel >= spec.maxLevel) return state;
  if (isUpgradeTechLocked(state, upgradeId)) return state;
  const cost = getUpgradeCost(spec, currentLevel === 0 ? 1 : currentLevel);
  if (state.cash < cost) return state;

  return {
    ...state,
    cash: state.cash - cost,
    upgrades: {
      ...state.upgrades,
      [upgradeId]: currentLevel + 1,
    },
  };
}

export function unlockReactorType(state: SimulationState, typeId: ReactorTypeId): SimulationState {
  if (state.unlockedReactors.includes(typeId)) return state;
  const spec = REACTOR_SPECS[typeId];
  if (spec.requiredTech && !state.research.completed.includes(spec.requiredTech)) return state;
  if (state.cash < spec.unlockCost) return state;
  return {
    ...state,
    cash: state.cash - spec.unlockCost,
    unlockedReactors: [...state.unlockedReactors, typeId],
  };
}

export function buildReactorOnPad(state: SimulationState, typeId: ReactorTypeId, padIndex: number): SimulationState {
  if (!state.unlockedReactors.includes(typeId)) return state;
  if (padIndex < 0 || padIndex > 5) return state;
  if (state.reactors.some((r) => r.padIndex === padIndex)) return state;
  const spec = REACTOR_SPECS[typeId];
  if (state.cash < spec.buildCost) return state;

  const uid = `reactor-${Date.now()}-${padIndex}`;
  const newReactor = createReactorInstance(typeId, padIndex, uid, false);
  return {
    ...state,
    cash: state.cash - spec.buildCost,
    reactors: [...state.reactors, newReactor],
    selectedReactorUid: uid,
  };
}

export function upgradeReactorCore(state: SimulationState, reactorUid: string): SimulationState {
  const target = state.reactors.find((r) => r.uid === reactorUid);
  if (!target || target.status === 'melted' || target.upgradeLevel >= 3) return state;
  const spec = REACTOR_SPECS[target.typeId];
  const cost = Math.round(spec.buildCost * 0.45 * target.upgradeLevel);
  if (state.cash < cost) return state;

  return {
    ...state,
    cash: state.cash - cost,
    reactors: state.reactors.map((r) => (r.uid === reactorUid ? { ...r, upgradeLevel: r.upgradeLevel + 1 } : r)),
  };
}

export function repairReactor(state: SimulationState, reactorUid: string): SimulationState {
  const target = state.reactors.find((r) => r.uid === reactorUid);
  if (!target) return state;

  if (target.status === 'melted') {
    // Initiate full 4-stage visible reconstruction sequence
    return startRebuildStage(state, reactorUid, true);
  }

  const damage = 100 - target.maintenanceHealthPct;
  if (damage < 2) return state;
  const repairCost = Math.round(damage * 240);
  if (state.cash < repairCost) return state;

  return {
    ...state,
    cash: state.cash - repairCost,
    reactors: state.reactors.map((r) =>
      r.uid === reactorUid ? { ...r, maintenanceHealthPct: 100, coreStressPct: Math.min(r.coreStressPct, 12) } : r
    ),
  };
}
