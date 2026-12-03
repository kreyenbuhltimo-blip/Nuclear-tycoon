import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateEmergencyCooling,
  buildReactorOnPad,
  buyGauge,
  buyPlantUpgrade,
  canStartResearch,
  createInitialSimulationState,
  isUpgradeTechLocked,
  normalizeSimulationState,
  repairReactor,
  startRebuildStage,
  startResearch,
  stepSimulation,
  updateReactorControls,
} from './engine';
import { ALL_REACTOR_TYPES, REACTOR_SPECS, RESEARCH_TECHS } from './catalog';

test('initial state creates starter PWR reactor, empty research tree, and locked advanced gauges', () => {
  const state = createInitialSimulationState();
  assert.equal(state.reactors.length, 1);
  assert.equal(state.reactors[0].typeId, 'PWR');
  assert.ok(state.unlockedGauges.includes('reactor_power'));
  assert.ok(state.unlockedGauges.includes('electricity_output'));
  assert.equal(state.unlockedGauges.includes('core_temperature'), false);
  assert.equal(state.research.completed.length, 0);
  assert.equal(state.research.active, null);
  assert.ok(state.cash > 0);
});

test('all 6 real reactor types have distinct specs and physical traits', () => {
  assert.deepEqual(ALL_REACTOR_TYPES, ['PWR', 'BWR', 'PHWR', 'RBMK', 'VVER', 'AGR']);
  assert.ok(REACTOR_SPECS.RBMK.voidSensitivity > 0.3);
  assert.ok(REACTOR_SPECS.PWR.voidSensitivity < 0);
  assert.ok(REACTOR_SPECS.AGR.baseEfficiency > REACTOR_SPECS.PWR.baseEfficiency);
  assert.ok(REACTOR_SPECS.PHWR.fuelCostPerMwh < REACTOR_SPECS.BWR.fuelCostPerMwh);
});

test('manual reactor controls directly affect thermal output, electric MW, and cash', () => {
  let state = createInitialSimulationState();
  const uid = state.reactors[0].uid;

  state = updateReactorControls(state, uid, {
    powerTargetPct: 80,
    pumpActive: true,
    pumpSpeedPct: 90,
    steamValvePct: 85,
    turbineEngaged: true,
    generatorEngaged: true,
  });

  const initialCash = state.cash;
  for (let i = 0; i < 40; i++) {
    state = stepSimulation(state, 0.25);
  }

  assert.ok(state.reactors[0].thermalMw > 500, 'thermal MW should rise with 80% power target');
  assert.ok(state.reactors[0].electricOutputMw > 140, 'electric MW should rise with turbine & generator engaged');
  assert.ok(state.cash > initialCash, 'plant should earn cash from generated electricity');

  state = updateReactorControls(state, uid, { generatorEngaged: false });
  state = stepSimulation(state, 0.25);
  assert.equal(state.reactors[0].electricOutputMw, 0);
});

test('research tree costs cash, progresses over simulation time, unlocks BWR and gated upgrades', () => {
  let state = createInitialSimulationState();
  state = { ...state, cash: 500000 };

  // Automation upgrade requires SCADA + PID research first
  assert.equal(isUpgradeTechLocked(state, 'autoCoolant'), true);
  assert.equal(canStartResearch(state, 'tech_phwr'), false);
  assert.equal(canStartResearch(state, 'tech_bwr'), true);

  // Pump lv 1 -> 2 is allowed before hydro tech, lv 2 -> 3 requires tech_hydro_pumps
  state = buyPlantUpgrade(state, 'coolingPumps');
  assert.equal(state.upgrades.coolingPumps, 2);
  assert.equal(isUpgradeTechLocked(state, 'coolingPumps'), true);

  // Start BWR research
  const cashBefore = state.cash;
  state = startResearch(state, 'tech_bwr');
  assert.equal(state.cash, cashBefore - RESEARCH_TECHS.tech_bwr.cost);
  assert.equal(state.research.active?.techId, 'tech_bwr');

  // Step until research finishes
  for (let i = 0; i < 60; i++) {
    state = stepSimulation(state, 0.25);
  }

  assert.equal(state.research.active, null);
  assert.ok(state.research.completed.includes('tech_bwr'));
  assert.ok(state.unlockedReactors.includes('BWR'));
  assert.equal(canStartResearch(state, 'tech_phwr'), true);

  // Build unlocked BWR reactor on pad 1
  state = buildReactorOnPad(state, 'BWR', 1);
  assert.equal(state.reactors.length, 2);
  assert.equal(state.reactors[1].typeId, 'BWR');
});

test('slower 5-phase meltdown requires sustained failure and 4-stage rebuild restores reactor & preserves unlocks', () => {
  let state = createInitialSimulationState();
  const uid = state.reactors[0].uid;

  state = buyGauge(state, 'core_temperature');
  state = { ...state, cash: 250000 };
  state = startResearch(state, 'tech_hydro_pumps');
  for (let i = 0; i < 65; i++) {
    state = stepSimulation(state, 0.25);
  }
  assert.ok(state.research.completed.includes('tech_hydro_pumps'));

  state = updateReactorControls(state, uid, {
    powerTargetPct: 100,
    pumpActive: false,
    steamValvePct: 0,
  });

  // After 8 seconds, reactor should NOT have instantly exploded (slower crisis progression)
  for (let i = 0; i < 32; i++) {
    state = stepSimulation(state, 0.25);
  }
  assert.notEqual(state.reactors[0].status, 'melted');

  let seenPhases = new Set<number>([state.reactors[0].crisisPhase]);
  let meltedAtSec = 0;
  for (let i = 0; i < 320; i++) {
    state = stepSimulation(state, 0.25);
    seenPhases.add(state.reactors[0].crisisPhase);
    if (state.reactors[0].status === 'melted') {
      meltedAtSec = 8 + (i + 1) * 0.25;
      break;
    }
  }

  assert.equal(state.reactors[0].status, 'melted');
  assert.equal(state.reactors[0].crisisPhase, 5);
  assert.equal(state.reactors[0].destructionLevel, 1);
  assert.ok(meltedAtSec >= 18, `expected meltdown >= 18s, got ${meltedAtSec}s`);
  assert.ok(seenPhases.has(3) && seenPhases.has(4), 'should pass through phase 3 and 4');
  assert.ok(state.meltdownCount >= 1);
  assert.equal(state.reactors[0].electricOutputMw, 0);

  // Trigger 4-stage visible reconstruction via repairReactor (auto-chains all 4 stages)
  state = { ...state, cash: 200000 };
  state = repairReactor(state, uid);
  assert.equal(state.reactors[0].status, 'melted');
  assert.equal(state.reactors[0].rebuildStage, 'demolish');
  assert.equal(state.reactors[0].rebuildActive, true);

  for (let i = 0; i < 200; i++) {
    state = stepSimulation(state, 0.25);
    if (state.reactors[0].status === 'offline') break;
  }

  assert.equal(state.reactors[0].status, 'offline');
  assert.equal(state.reactors[0].destructionLevel, 0);
  assert.equal(state.reactors[0].rebuildStage, 'none');
  assert.ok(state.unlockedGauges.includes('core_temperature'));
  assert.ok(state.research.completed.includes('tech_hydro_pumps'));
});

test('minor cooling mistake stabilizes in Phase 2/3 without catastrophe and SCRAM + emergency cooling recovers crisis', () => {
  let state = createInitialSimulationState();
  const uid = state.reactors[0].uid;

  // Mild undercooling: should warn in Phase 2/3 without exploding over 40s
  state = updateReactorControls(state, uid, {
    powerTargetPct: 72,
    pumpActive: true,
    pumpSpeedPct: 48,
    steamValvePct: 55,
  });
  for (let i = 0; i < 160; i++) {
    state = stepSimulation(state, 0.25);
  }
  assert.notEqual(state.reactors[0].status, 'melted');
  assert.ok(state.reactors[0].crisisPhase <= 3);

  // Escalate to Phase 3/4 via complete pump cut, then avert crisis with SCRAM + Emergency Cooling + Relief
  state = updateReactorControls(state, uid, { powerTargetPct: 100, pumpActive: false, steamValvePct: 0 });
  for (let i = 0; i < 85; i++) {
    state = stepSimulation(state, 0.25);
    if (state.reactors[0].crisisPhase >= 3) break;
  }
  assert.ok(state.reactors[0].crisisPhase >= 3);

  state = activateEmergencyCooling(state, uid);
  state = updateReactorControls(state, uid, { emergencyReliefActive: true });
  for (let i = 0; i < 80; i++) {
    state = stepSimulation(state, 0.25);
  }
  assert.notEqual(state.reactors[0].status, 'melted');
  assert.ok(state.reactors[0].crisisPhase <= 2, `expected crisis averted to phase <=2, got ${state.reactors[0].crisisPhase}`);
});

test('multi-loop cooling models pump cavitation and normalizeSimulationState preserves destroyed & rebuild state', () => {
  let state = createInitialSimulationState();
  const uid = state.reactors[0].uid;

  // High thermal output with very low pump speed causes hot-leg cavitation
  state = updateReactorControls(state, uid, {
    powerTargetPct: 95,
    pumpActive: true,
    pumpSpeedPct: 18,
    steamValvePct: 60,
  });
  for (let i = 0; i < 45; i++) {
    state = stepSimulation(state, 0.25);
  }
  assert.ok(state.reactors[0].pumpCavitationPct > 15, 'cavitation should build up under high temp & low pump speed');
  assert.ok(state.reactors[0].condenserTempC > 30);
  assert.ok(state.reactors[0].coolingEfficiencyPct < 75);

  // Simulate saving and reloading a melted reactor midway through debris clearance
  const ruinedSave = {
    ...state,
    reactors: [
      {
        ...state.reactors[0],
        status: 'melted' as const,
        crisisPhase: 5 as const,
        destructionLevel: 1,
        rebuildStage: 'clear_debris' as const,
        rebuildProgressPct: 45,
        debrisClearedPct: 45,
      },
    ],
  };
  const hydrated = normalizeSimulationState(JSON.parse(JSON.stringify(ruinedSave)));
  assert.equal(hydrated.reactors[0].status, 'melted');
  assert.equal(hydrated.reactors[0].destructionLevel, 1);
  assert.equal(hydrated.reactors[0].rebuildStage, 'clear_debris');
  assert.equal(hydrated.reactors[0].debrisClearedPct, 45);
  assert.ok(startRebuildStage(hydrated, uid, false).reactors[0].rebuildActive);
});
