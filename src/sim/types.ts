export type ReactorTypeId = 'PWR' | 'BWR' | 'PHWR' | 'RBMK' | 'VVER' | 'AGR';

export type GaugeId =
  | 'reactor_power'
  | 'electricity_output'
  | 'core_temperature'
  | 'core_stress'
  | 'cooling_efficiency'
  | 'coolant_flow'
  | 'steam_pressure'
  | 'turbine_efficiency'
  | 'reactor_stability'
  | 'system_warnings'
  | 'generator_status'
  | 'maintenance_status';

export type WeatherMode = 'clear' | 'rain' | 'fog' | 'snow';

// Strictly First-Person camera mode as required by the realism overhaul
export type CameraMode = 'first_person';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type ReactorStatus = 'offline' | 'running' | 'warning' | 'critical' | 'scram' | 'melted';

export type CrisisPhase = 1 | 2 | 3 | 4 | 5;

export type CoolingState =
  | 'offline'
  | 'optimal'
  | 'strained'
  | 'cavitation'
  | 'degraded'
  | 'critical_loss';

export type RebuildStage =
  | 'none'
  | 'demolish'
  | 'clear_debris'
  | 'structure'
  | 'machinery';

export type ResearchBranch = 'reactor' | 'cooling' | 'energy' | 'automation';

export type ResearchTechId =
  | 'tech_bwr'
  | 'tech_phwr'
  | 'tech_rbmk'
  | 'tech_vver'
  | 'tech_agr'
  | 'tech_hydro_pumps'
  | 'tech_hyper_towers'
  | 'tech_superheat_turbines'
  | 'tech_hv_grid'
  | 'tech_scada_telemetry'
  | 'tech_pid_control'
  | 'tech_auto_scram';

export interface ResearchTechSpec {
  id: ResearchTechId;
  branch: ResearchBranch;
  name: string;
  description: string;
  effectSummary: string;
  cost: number;
  durationSec: number;
  prerequisites: ResearchTechId[];
}

export interface ActiveResearch {
  techId: ResearchTechId;
  elapsedSec: number;
  totalSec: number;
}

export interface ResearchState {
  completed: ResearchTechId[];
  active: ActiveResearch | null;
}

export interface ReactorSpec {
  id: ReactorTypeId;
  name: string;
  shortLabel: string;
  description: string;
  unlockCost: number;
  requiredTech?: ResearchTechId;
  buildCost: number;
  maxThermalMw: number;
  baseEfficiency: number;
  nominalTempC: number;
  warningTempC: number;
  criticalTempC: number;
  meltdownTempC: number;
  nominalPressureBar: number;
  maxPressureBar: number;
  voidSensitivity: number; // Positive = dangerous surge if coolant drops (e.g. RBMK)
  thermalInertia: number; // Higher = slower heatup/cooldown
  fuelCostPerMwh: number;
  maintenanceWearRate: number;
  coolingDemandFactor: number;
}

export interface GaugeSpec {
  id: GaugeId;
  label: string;
  shortLabel: string;
  unit: string;
  cost: number;
  starterUnlocked: boolean;
  requiresScadaTech?: boolean;
  description: string;
}

export type UpgradeKey =
  | 'coolingPumps'
  | 'coolingTowers'
  | 'steamTurbines'
  | 'generators'
  | 'powerGrid'
  | 'controlCenter'
  | 'autoCoolant'
  | 'autoScram';

export interface UpgradeSpec {
  id: UpgradeKey;
  name: string;
  category: 'cooling' | 'generation' | 'grid' | 'control' | 'automation';
  description: string;
  maxLevel: number;
  baseCost: number;
  costMultiplier: number;
  requiredTech?: ResearchTechId;
  techGateFromLevel?: number; // e.g., level >= 3 requires requiredTech
}

export interface ReactorInstance {
  uid: string;
  padIndex: number; // 0..5 on the plant site
  typeId: ReactorTypeId;
  name: string;
  // Manual player controls
  powerTargetPct: number; // 0..100 control rod withdrawal
  pumpActive: boolean;
  pumpSpeedPct: number; // 0..100 manual pump speed
  steamValvePct: number; // 0..100 valve opening
  turbineEngaged: boolean;
  generatorEngaged: boolean;
  scramActive: boolean;
  autoControlEnabled: boolean; // Only usable if autoCoolant/autoScram bought
  emergencyReliefActive: boolean; // Opens safety relief valves to vent excess pressure

  // Live physical simulation variables
  actualThermalPct: number; // 0..125
  thermalMw: number;
  coreTempC: number;
  coreStressPct: number; // 0..100
  coolantFlowKgS: number;
  coolingEfficiencyPct: number; // 0..100
  steamPressureBar: number;
  turbineRpm: number; // 0..3600
  turbineEfficiencyPct: number; // 0..100
  electricOutputMw: number;
  stabilityPct: number; // 0..100
  maintenanceHealthPct: number; // 0..100
  meltdownTimerSec: number; // Legacy monotonic crisis accumulator (kept in sync with crisisProgress)
  status: ReactorStatus;
  upgradeLevel: number; // 1..3 per-reactor core upgrade
  historyTemp: number[]; // Recent telemetry for CRT / HUD sparklines
  historyOutput: number[];

  // Multi-loop cooling diagnostics
  coolingState: CoolingState;
  primaryLoopFlowKgS: number;
  primaryLoopTempC: number;
  secondaryLoopPressureBar: number;
  condenserTempC: number;
  tertiaryTowerLoadPct: number;
  reservoirIntakeTempC: number;
  pumpCavitationPct: number;
  coolingFaultMessage: string | null;

  // 5-stage progressive crisis model
  crisisPhase: CrisisPhase;
  crisisProgress: number; // 0..1 (Phase 1 <0.08, Phase 2 <0.30, Phase 3 <0.62, Phase 4 <1.0, Phase 5 = 1.0)
  crisisEtaSec: number; // Estimated seconds until Phase 5 if unmitigated
  crisisCause: string | null;
  emergencyCoolantSec: number; // Active emergency boron/ECC injection remaining
  emergencyCoolantCooldownSec: number;

  // Permanent building destruction & staged visible reconstruction
  destructionLevel: number; // 0 = intact, 0.25..0.55 = Phase 3/4 heat damage, 1.0 = collapsed
  rebuildStage: RebuildStage;
  rebuildProgressPct: number; // 0..100 within current rebuild stage
  rebuildActive: boolean;
  rebuildAutoChain: boolean;
  debrisClearedPct: number; // 0..100 (progressively clears debris piles during clear_debris)
}

export interface PlantEvent {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  remainingSec: number;
  priceMultiplier?: number;
  coolingPenalty?: number;
  affectedReactorUid?: string;
}

export interface PlantUpgrades {
  coolingPumps: number;
  coolingTowers: number;
  steamTurbines: number;
  generators: number;
  powerGrid: number;
  controlCenter: number;
  autoCoolant: number; // 0 = locked, 1 = unlocked
  autoScram: number; // 0 = locked, 1 = unlocked
}

export interface SimulationState {
  cash: number;
  totalRevenue: number;
  totalExpenses: number;
  netRatePerSec: number;
  totalElectricMw: number;
  gridCapacityMw: number;
  totalMwhSold: number;
  marketPricePerMwh: number;
  timeOfDayHours: number; // 0..24
  dayCount: number;
  simElapsedSec: number;
  timeSpeed: 0 | 1 | 2 | 4;
  weather: WeatherMode;
  unlockedReactors: ReactorTypeId[];
  unlockedGauges: GaugeId[];
  upgrades: PlantUpgrades;
  research: ResearchState;
  reactors: ReactorInstance[];
  selectedReactorUid: string;
  activeEvents: PlantEvent[];
  eventCooldownSec: number;
  meltdownCount: number;
  lastWarningBanner: string | null;
}
