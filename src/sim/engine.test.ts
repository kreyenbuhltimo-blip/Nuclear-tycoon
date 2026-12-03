import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReactorOnPad,
  buyGauge,
  buyPlantUpgrade,
  canStartResearch,
  createInitialSimulationState,
  isUpgradeTechLocked,
  repairReactor,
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

test('disabling cooling at high power causes overheating and meltdown, rebuild preserves unlocks & research', () => {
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

  for (let i = 0; i < 160; i++) {
    state = stepSimulation(state, 0.25);
    if (state.reactors[0].status === 'melted') break;
  }

  assert.equal(state.reactors[0].status, 'melted');
  assert.ok(state.meltdownCount >= 1);
  assert.equal(state.reactors[0].electricOutputMw, 0);

  state = { ...state, cash: 100000 };
  state = repairReactor(state, uid);
  assert.equal(state.reactors[0].status, 'offline');
  assert.ok(state.unlockedGauges.includes('core_temperature'));
  assert.ok(state.research.completed.includes('tech_hydro_pumps'));
});
