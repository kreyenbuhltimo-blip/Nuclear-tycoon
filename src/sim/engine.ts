import {
  ALL_GAUGE_IDS,
  GAUGE_SPECS,
  REACTOR_SPECS,
  RESEARCH_TECHS,
  UPGRADE_SPECS,
  getUpgradeCost,
} from './catalog';
import type {
  GaugeId,
  PlantEvent,
  ReactorInstance,
  ReactorStatus,
  ReactorTypeId,
  ResearchTechId,
  SimulationState,
  UpgradeKey,
  WeatherMode,
} from './types';

export function createReactorInstance(
  typeId: ReactorTypeId,
  padIndex: number,
  uid: string,
  starter = false
): ReactorInstance {
  const spec = REACTOR_SPECS[typeId];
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

    actualThermalPct: starter ? 38 : 0,
    thermalMw: starter ? Math.round(spec.maxThermalMw * 0.38) : 0,
    coreTempC: starter ? 265 : 45,
    coreStressPct: 4,
    coolantFlowKgS: starter ? 1920 : 0,
    coolingEfficiencyPct: starter ? 84 : 100,
    steamPressureBar: starter ? spec.nominalPressureBar * 0.65 : 1,
    turbineRpm: starter ? 2550 : 0,
    turbineEfficiencyPct: starter ? 76 : 0,
    electricOutputMw: starter ? Math.round(spec.maxThermalMw * 0.38 * spec.baseEfficiency * 0.54) : 0,
    stabilityPct: 96,
    maintenanceHealthPct: 100,
    meltdownTimerSec: 0,
    status: starter ? 'running' : 'offline',
    upgradeLevel: 1,
    historyTemp: Array.from({ length: 24 }, () => (starter ? 265 : 45)),
    historyOutput: Array.from({ length: 24 }, () =>
      starter ? Math.round(spec.maxThermalMw * 0.38 * spec.baseEfficiency * 0.54) : 0
    ),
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

      // Automatically unlock reactor types associated with completed reactor tech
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

  const activeCount = Math.max(1, state.reactors.filter((r) => r.status !== 'melted').length);
  const pumpResearchMult = hasHydroTech ? 1.12 : 1.0;
  const towerResearchMult = hasTowerTech ? 1.15 : 1.0;
  const totalCoolingCap =
    (1 + (state.upgrades.coolingPumps - 1) * 0.35) *
    pumpResearchMult *
    (1 + (state.upgrades.coolingTowers - 1) * 0.4) *
    towerResearchMult *
    weatherCool;
  const perReactorCoolingCap = totalCoolingCap / Math.max(1, Math.sqrt(activeCount));
  const turbineTechBonus = (1 + (state.upgrades.steamTurbines - 1) * 0.14) * (hasSuperheatTech ? 1.06 : 1.0);
  const generatorTechBonus = 1 + (state.upgrades.generators - 1) * 0.25;
  const controlWearReduction = Math.max(0.45, 1 - (state.upgrades.controlCenter - 1) * 0.12);

  let totalElectricMw = 0;
  let totalFuelAndOpCostPerSec = 0;
  let meltdownCountDelta = 0;
  let meltdownPenaltyCash = 0;
  let warningBanner: string | null = null;

  const updatedReactors: ReactorInstance[] = state.reactors.map((r) => {
    const spec = REACTOR_SPECS[r.typeId];
    if (r.status === 'melted') {
      return {
        ...r,
        thermalMw: 0,
        electricOutputMw: 0,
        turbineRpm: Math.max(0, r.turbineRpm - 600 * dt),
        coreTempC: Math.max(180, r.coreTempC - 12 * dt),
        steamPressureBar: Math.max(1, r.steamPressureBar - 8 * dt),
      };
    }

    let pumpSpeedPct = r.pumpSpeedPct;
    let steamValvePct = r.steamValvePct;
    let scramActive = r.scramActive;

    if (r.autoControlEnabled && state.upgrades.autoCoolant > 0 && !scramActive) {
      const desiredCooling = Math.min(100, Math.max(25, r.powerTargetPct * 1.05));
      pumpSpeedPct = pumpSpeedPct + (desiredCooling - pumpSpeedPct) * Math.min(1, dt * 2.5);
      const desiredValve = Math.min(100, Math.max(15, r.powerTargetPct * 0.95));
      steamValvePct = steamValvePct + (desiredValve - steamValvePct) * Math.min(1, dt * 2.5);
    }
    if (r.autoControlEnabled && state.upgrades.autoScram > 0 && r.coreTempC >= spec.criticalTempC) {
      scramActive = true;
    }

    const reactorScale = 1 + (r.upgradeLevel - 1) * 0.22;
    const effectivePowerTarget = scramActive ? 0 : r.powerTargetPct;

    let eventCoolingPenalty = 1.0;
    for (const ev of remainingEvents) {
      if (ev.coolingPenalty && (!ev.affectedReactorUid || ev.affectedReactorUid === r.uid)) {
        eventCoolingPenalty *= ev.coolingPenalty;
      }
    }

    const pumpFactor = r.pumpActive ? (pumpSpeedPct / 100) * perReactorCoolingCap * eventCoolingPenalty : 0.04;
    const wearCoolPenalty = 0.55 + 0.45 * (r.maintenanceHealthPct / 100);
    const coolantFlowKgS = Math.round(3200 * pumpFactor * wearCoolPenalty);

    const coolingRequired = Math.max(0.1, (r.actualThermalPct / 100) * spec.coolingDemandFactor * reactorScale);
    const coolingRatio = pumpFactor / coolingRequired;
    const coolingEfficiencyPct = Math.round(Math.max(0, Math.min(100, coolingRatio * 72)));

    let voidReactivityBoost = 0;
    if (spec.voidSensitivity > 0 && effectivePowerTarget > 5 && coolingRatio < 0.72) {
      voidReactivityBoost = (0.72 - coolingRatio) * spec.voidSensitivity * 55;
    }

    const targetThermalWithVoid = Math.min(130, effectivePowerTarget + voidReactivityBoost);
    const thermalRate = (scramActive ? 18 : 6.5) / spec.thermalInertia;
    const actualThermalPct =
      r.actualThermalPct + (targetThermalWithVoid - r.actualThermalPct) * Math.min(1, dt * thermalRate);

    const thermalMw = Math.round(spec.maxThermalMw * reactorScale * (actualThermalPct / 100));

    const powerFrac = actualThermalPct / 100;
    const heatedBase =
      actualThermalPct > 0.5
        ? 42 + (spec.nominalTempC - 42) * Math.pow(Math.max(0.05, powerFrac) / 0.7, 0.32)
        : 42;
    const coolingMismatchTemp =
      coolingRatio < 1.0
        ? (1.0 - coolingRatio) * spec.nominalTempC * 1.45
        : -Math.min(0.14, (coolingRatio - 1.0) * 0.06) * spec.nominalTempC;
    const valveBackpressureHeat =
      actualThermalPct > 5 && steamValvePct < 25 ? (25 - steamValvePct) * 2.2 : 0;

    const overheatingDrive =
      pumpFactor < 0.25 && actualThermalPct > 20 ? actualThermalPct * 8.5 : 0;
    const targetTemp = Math.max(
      40,
      heatedBase + coolingMismatchTemp / wearCoolPenalty + valveBackpressureHeat + overheatingDrive
    );
    const tempResponse = 0.45 / spec.thermalInertia;
    const coreTempC = Math.max(35, r.coreTempC + (targetTemp - r.coreTempC) * Math.min(1, dt * tempResponse));

    const pressureGeneration =
      (coreTempC / spec.nominalTempC) * spec.nominalPressureBar * (0.45 + 0.55 * powerFrac);
    const valveRelief = 0.5 + (steamValvePct / 100) * 0.5;
    const targetPressure = Math.max(1, pressureGeneration / valveRelief);
    const steamPressureBar = Math.max(1, r.steamPressureBar + (targetPressure - r.steamPressureBar) * Math.min(1, dt * 1.4));

    const steamEnergyFactor = Math.min(
      1.2,
      (steamPressureBar / spec.nominalPressureBar) * Math.pow(Math.max(0, steamValvePct) / 100, 0.45)
    );
    const targetRpm =
      r.turbineEngaged && steamValvePct > 2 ? Math.min(3600, 3000 * Math.pow(steamEnergyFactor, 0.28)) : 0;
    const turbineRpm = r.turbineRpm + (targetRpm - r.turbineRpm) * Math.min(1, dt * 1.8);
    const rpmMatch = turbineRpm > 800 ? Math.max(0.25, 1 - Math.abs(turbineRpm - 3000) / 3500) : 0;
    const turbineEfficiencyPct = r.turbineEngaged
      ? Math.round(Math.min(100, spec.baseEfficiency * 240 * turbineTechBonus * rpmMatch * (0.65 + 0.35 * (r.maintenanceHealthPct / 100))))
      : 0;

    const maxGenMw = spec.maxThermalMw * spec.baseEfficiency * reactorScale * generatorTechBonus * 1.25;
    const rawElectricMw =
      r.turbineEngaged && r.generatorEngaged && turbineRpm > 900
        ? thermalMw * spec.baseEfficiency * turbineTechBonus * rpmMatch * (steamValvePct / 100) * (0.7 + 0.3 * (r.maintenanceHealthPct / 100))
        : 0;
    const electricOutputMw = Math.round(Math.min(maxGenMw, rawElectricMw));
    totalElectricMw += electricOutputMw;

    const tempExcess = Math.max(0, (coreTempC - spec.warningTempC) / Math.max(1, spec.meltdownTempC - spec.warningTempC));
    const pressureExcess = Math.max(0, (steamPressureBar - spec.maxPressureBar) / spec.maxPressureBar);
    const targetStress = Math.min(100, 4 + tempExcess * 75 + pressureExcess * 45 + (100 - r.maintenanceHealthPct) * 0.25);
    const coreStressPct = Math.max(0, Math.min(100, r.coreStressPct + (targetStress - r.coreStressPct) * Math.min(1, dt * 0.7)));

    const targetStability = Math.max(
      0,
      Math.min(100, 100 - tempExcess * 55 - pressureExcess * 35 - (voidReactivityBoost > 5 ? voidReactivityBoost * 1.1 : 0))
    );
    const stabilityPct = Math.max(0, Math.min(100, r.stabilityPct + (targetStability - r.stabilityPct) * Math.min(1, dt * 0.9)));

    const stressWearMultiplier = 1 + (coreStressPct / 100) * 2.2;
    const wearDelta =
      (actualThermalPct > 1 ? spec.maintenanceWearRate * (0.3 + actualThermalPct / 100) * stressWearMultiplier * controlWearReduction : 0.002) *
      dt;
    const maintenanceHealthPct = Math.max(5, r.maintenanceHealthPct - wearDelta);

    let meltdownTimerSec = r.meltdownTimerSec;
    let status: ReactorStatus = scramActive ? 'scram' : actualThermalPct > 1.5 || r.powerTargetPct > 0 ? 'running' : 'offline';

    if (coreTempC >= spec.criticalTempC || coreStressPct >= 90 || steamPressureBar >= spec.maxPressureBar * 1.12) {
      status = 'critical';
      meltdownTimerSec += dt;
      warningBanner = `KRITISCH: ${r.name} überhitzt (${Math.round(coreTempC)}°C)! Kühlung erhöhen oder SCRAM auslösen!`;
    } else if (coreTempC >= spec.warningTempC || coreStressPct >= 62 || stabilityPct < 55) {
      status = 'warning';
      meltdownTimerSec = Math.max(0, meltdownTimerSec - dt * 1.5);
      if (!warningBanner) {
        warningBanner = `WARNUNG: ${r.name} unter hoher thermischer Last (${Math.round(coreTempC)}°C).`;
      }
    } else {
      meltdownTimerSec = Math.max(0, meltdownTimerSec - dt * 2.5);
    }

    if (coreTempC >= spec.meltdownTempC || meltdownTimerSec >= 7.5) {
      status = 'melted';
      meltdownCountDelta += 1;
      meltdownPenaltyCash += 35000;
      warningBanner = `KERNSCHMELZE in ${r.name}! Explosion im Reaktorgebäude — Dekontamination erforderlich!`;
    }

    const fuelCostSec = (thermalMw * spec.fuelCostPerMwh) / 3600 + (r.pumpActive ? 3.5 : 0) + 4.0 * controlWearReduction;
    totalFuelAndOpCostPerSec += fuelCostSec;

    const shouldSample = Math.floor(state.simElapsedSec * 2) !== Math.floor((state.simElapsedSec + dt) * 2);
    const historyTemp = shouldSample ? [...r.historyTemp.slice(1), Math.round(coreTempC)] : r.historyTemp;
    const historyOutput = shouldSample ? [...r.historyOutput.slice(1), electricOutputMw] : r.historyOutput;

    return {
      ...r,
      pumpSpeedPct,
      steamValvePct,
      scramActive,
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
      meltdownTimerSec,
      status,
      historyTemp,
      historyOutput,
    };
  });

  const exportedMw = Math.min(totalElectricMw, gridCapacityMw);
  const revenuePerSec = (exportedMw / 100) * marketPrice * 0.55;
  const netRatePerSec = revenuePerSec - totalFuelAndOpCostPerSec;

  const cashDelta = netRatePerSec * dt - meltdownPenaltyCash;
  const totalMwhDelta = (exportedMw * dt) / 60;

  return {
    ...state,
    cash: Math.max(0, state.cash + cashDelta),
    totalRevenue: state.totalRevenue + revenuePerSec * dt,
    totalExpenses: state.totalExpenses + totalFuelAndOpCostPerSec * dt + meltdownPenaltyCash,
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
  const spec = REACTOR_SPECS[target.typeId];

  if (target.status === 'melted') {
    const rebuildCost = Math.round(spec.buildCost * 0.65);
    if (state.cash < rebuildCost) return state;
    const rebuilt = createReactorInstance(target.typeId, target.padIndex, target.uid, false);
    rebuilt.upgradeLevel = target.upgradeLevel;
    return {
      ...state,
      cash: state.cash - rebuildCost,
      reactors: state.reactors.map((r) => (r.uid === reactorUid ? rebuilt : r)),
    };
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
