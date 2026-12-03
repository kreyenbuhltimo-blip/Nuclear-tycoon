import * as THREE from 'three';
import type {
  GaugeId,
  ReactorInstance,
  ReactorTypeId,
  SimulationState,
  UpgradeKey,
} from '../sim/types';
import {
  ALL_GAUGE_IDS,
  ALL_REACTOR_TYPES,
  GAUGE_SPECS,
  REACTOR_SPECS,
  RESEARCH_TECHS,
  UPGRADE_SPECS,
  getUpgradeCost,
} from '../sim/catalog';
import {
  CRISIS_PHASE_INFO,
  REBUILD_STAGE_META,
  getRebuildStageCost,
  isGaugeTechLocked,
  isUpgradeTechLocked,
} from '../sim/engine';

export interface ProceduralTextureSet {
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  steelMap: THREE.CanvasTexture;
  steelRoughness: THREE.CanvasTexture;
  floorGrateMap: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  terrainMap: THREE.CanvasTexture;
  claddingMap: THREE.CanvasTexture;
  claddingBump: THREE.CanvasTexture;
  towerRedWhiteMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface UpgradeBoardHitbox {
  id: string;
  uMin: number;
  uMax: number;
  vMin: number; // 0 = bottom, 1 = top (Three.js UV convention!)
  vMax: number;
  label: string;
  action:
    | { kind: 'tab'; tab: UpgradeBoardTab }
    | { kind: 'buy_upgrade'; key: UpgradeKey }
    | { kind: 'buy_gauge'; gaugeId: GaugeId }
    | { kind: 'build_reactor'; typeId: ReactorTypeId; padIndex: number }
    | { kind: 'core_upgrade'; reactorUid: string }
    | { kind: 'repair_reactor'; reactorUid: string }
    | { kind: 'select_reactor'; reactorUid: string };
}

export type UpgradeBoardTab = 'upgrades' | 'gauges' | 'reactors' | 'maintenance';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSignTexture(title: string, subtitle: string, accent = '#eab308'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 118);

  ctx.fillStyle = accent;
  ctx.fillRect(14, 14, 14, 100);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(title, 42, 62);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(subtitle, 42, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. High-resolution weathered precast concrete + tie holes + bump
  const [concC, concCtx] = makeCanvas(1024, 1024);
  const [concB, concBCtx] = makeCanvas(1024, 1024);
  concCtx.fillStyle = '#7b828a';
  concCtx.fillRect(0, 0, 1024, 1024);
  concBCtx.fillStyle = '#808080';
  concBCtx.fillRect(0, 0, 1024, 1024);

  for (let i = 0; i < 14000; i++) {
    const x = (i * 137) % 1024;
    const y = (i * 269) % 1024;
    const v = 100 + ((i * 29) % 48);
    concCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    concCtx.fillRect(x, y, 2, 2);
    const bv = 108 + ((i * 37) % 42);
    concBCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    concBCtx.fillRect(x, y, 2, 2);
  }
  concCtx.strokeStyle = 'rgba(34,40,46,0.5)';
  concCtx.lineWidth = 3;
  concBCtx.strokeStyle = '#363636';
  concBCtx.lineWidth = 4;
  for (let g = 0; g < 1024; g += 256) {
    concCtx.beginPath();
    concCtx.moveTo(0, g);
    concCtx.lineTo(1024, g);
    concCtx.moveTo(g, 0);
    concCtx.lineTo(g, 1024);
    concCtx.stroke();

    concBCtx.beginPath();
    concBCtx.moveTo(0, g);
    concBCtx.lineTo(1024, g);
    concBCtx.moveTo(g, 0);
    concBCtx.lineTo(g, 1024);
    concBCtx.stroke();
  }
  concCtx.fillStyle = 'rgba(32,37,42,0.58)';
  for (let y = 64; y < 1024; y += 128) {
    for (let x = 64; x < 1024; x += 128) {
      concCtx.beginPath();
      concCtx.arc(x, y, 4, 0, Math.PI * 2);
      concCtx.fill();
    }
  }

  // 2. Brushed stainless steel + panel seams + rivets
  const [stC, stCtx] = makeCanvas(512, 512);
  const [stR, stRCtx] = makeCanvas(512, 512);
  stCtx.fillStyle = '#9aa4af';
  stCtx.fillRect(0, 0, 512, 512);
  stRCtx.fillStyle = '#525252';
  stRCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const shade = 138 + ((y * 19) % 30);
    stCtx.fillStyle = `rgba(${shade},${shade + 5},${shade + 10},0.3)`;
    stCtx.fillRect(0, y, 512, 1);
    const rShade = 58 + ((y * 23) % 45);
    stRCtx.fillStyle = `rgb(${rShade},${rShade},${rShade})`;
    stRCtx.fillRect(0, y, 512, 1);
  }
  stCtx.strokeStyle = 'rgba(28,34,42,0.5)';
  stCtx.lineWidth = 2;
  for (let p = 0; p < 512; p += 256) {
    for (let q = 0; q < 512; q += 256) {
      stCtx.strokeRect(p + 2, q + 2, 252, 252);
    }
  }

  // 3. Industrial diamond-plate / grated steel deck
  const [grC, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#2c3440';
  grCtx.fillRect(0, 0, 256, 256);
  grCtx.strokeStyle = '#475569';
  grCtx.lineWidth = 2;
  for (let x = 0; x < 256; x += 32) {
    grCtx.beginPath();
    grCtx.moveTo(x, 0);
    grCtx.lineTo(x, 256);
    grCtx.moveTo(0, x);
    grCtx.lineTo(256, x);
    grCtx.stroke();
  }
  grCtx.fillStyle = '#64748b';
  for (let y = 8; y < 256; y += 16) {
    for (let x = 8; x < 256; x += 16) {
      grCtx.fillRect(x - 2, y - 1, 5, 2);
    }
  }

  // 4. Yellow/black hazard striping
  const [hazC, hazCtx] = makeCanvas(256, 256);
  hazCtx.fillStyle = '#eab308';
  hazCtx.fillRect(0, 0, 256, 256);
  hazCtx.fillStyle = '#14171c';
  for (let i = -256; i < 512; i += 48) {
    hazCtx.beginPath();
    hazCtx.moveTo(i, 0);
    hazCtx.lineTo(i + 24, 0);
    hazCtx.lineTo(i + 24 - 256, 256);
    hazCtx.lineTo(i - 256, 256);
    hazCtx.closePath();
    hazCtx.fill();
  }

  // 5. Plant asphalt & safety road markings
  const [aspC, aspCtx] = makeCanvas(512, 512);
  aspCtx.fillStyle = '#252930';
  aspCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7000; i++) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    const v = 30 + ((i * 13) % 24);
    aspCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    aspCtx.fillRect(x, y, 2, 2);
  }
  aspCtx.fillStyle = 'rgba(234,179,8,0.65)';
  aspCtx.fillRect(16, 0, 8, 512);
  aspCtx.fillRect(488, 0, 8, 512);
  aspCtx.fillStyle = 'rgba(226,232,240,0.55)';
  for (let y = 0; y < 512; y += 64) {
    aspCtx.fillRect(252, y, 8, 36);
  }

  // 6. Natural terrain grass/earth
  const [terC, terCtx] = makeCanvas(512, 512);
  terCtx.fillStyle = '#3c4a35';
  terCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8500; i++) {
    const x = (i * 83) % 512;
    const y = (i * 157) % 512;
    const g = 58 + ((i * 17) % 34);
    const r = 46 + ((i * 11) % 26);
    const b = 38 + ((i * 7) % 18);
    terCtx.fillStyle = `rgb(${r},${g},${b})`;
    terCtx.fillRect(x, y, 4, 4);
  }

  // 7. Corrugated industrial steel cladding
  const [cldC, cldCtx] = makeCanvas(256, 256);
  const [cldB, cldBCtx] = makeCanvas(256, 256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 24) * 0.5 + 0.5;
    const c = Math.round(74 + wave * 34);
    cldCtx.fillStyle = `rgb(${c},${c + 6},${c + 12})`;
    cldCtx.fillRect(x, 0, 1, 256);
    const b = Math.round(80 + wave * 120);
    cldBCtx.fillStyle = `rgb(${b},${b},${b})`;
    cldBCtx.fillRect(x, 0, 1, 256);
  }

  // 8. Aviation red/white stack stripes
  const [rwC, rwCtx] = makeCanvas(256, 512);
  for (let y = 0; y < 512; y += 64) {
    rwCtx.fillStyle = (y / 64) % 2 === 0 ? '#b91c1c' : '#d8dde3';
    rwCtx.fillRect(0, y, 256, 64);
  }

  // 9. Soft radial contact shadow
  const [shC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);

  const concreteMap = configureTexture(concC, true, 3, 3, aniso);
  const concreteBump = configureTexture(concB, false, 3, 3, aniso);
  const steelMap = configureTexture(stC, true, 2, 2, aniso);
  const steelRoughness = configureTexture(stR, false, 2, 2, aniso);
  const floorGrateMap = configureTexture(grC, true, 6, 6, aniso);
  const hazardMap = configureTexture(hazC, true, 4, 1, aniso);
  const asphaltMap = configureTexture(aspC, true, 1, 8, aniso);
  const terrainMap = configureTexture(terC, true, 24, 24, aniso);
  const claddingMap = configureTexture(cldC, true, 4, 2, aniso);
  const claddingBump = configureTexture(cldB, false, 4, 2, aniso);
  const towerRedWhiteMap = configureTexture(rwC, true, 1, 1, aniso);
  const contactShadowMap = configureTexture(shC, true, 1, 1, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  return {
    concreteMap,
    concreteBump,
    steelMap,
    steelRoughness,
    floorGrateMap,
    hazardMap,
    asphaltMap,
    terrainMap,
    claddingMap,
    claddingBump,
    towerRedWhiteMap,
    contactShadowMap,
    dispose: () => {
      concreteMap.dispose();
      concreteBump.dispose();
      steelMap.dispose();
      steelRoughness.dispose();
      floorGrateMap.dispose();
      hazardMap.dispose();
      asphaltMap.dispose();
      terrainMap.dispose();
      claddingMap.dispose();
      claddingBump.dispose();
      towerRedWhiteMap.dispose();
      contactShadowMap.dispose();
    },
  };
}

/**
 * Industrial SCADA / DCS software screens inside the Modern Control Room (5 monitors: 0..4)
 */
export function drawControlMonitorScreen(
  ctx: CanvasRenderingContext2D,
  screenIndex: number,
  reactor: ReactorInstance | undefined,
  state: SimulationState
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = '#060a0f';
  ctx.fillRect(0, 0, w, h);

  // SCADA matrix background grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  if (!reactor) {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('KEIN REAKTORBLOCK AKTIV', 28, 60);
    return;
  }

  const spec = REACTOR_SPECS[reactor.typeId];
  const unlocked = state.unlockedGauges;
  const has = (id: GaugeId) => unlocked.includes(id);

  // Header strip common to industrial DCS monitors
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(6, 6, w - 12, 34);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 15px monospace';
  const titles = [
    `DCS-01 // KERN-TELEMETRIE [${reactor.name}]`,
    `DCS-02 // THERMISCHES PROFIL & FLUX`,
    `DCS-03 // P&ID KREISLAUF-ÜBERSICHT`,
    `DCS-04 // TURBINE, GENERATOR & NETZ`,
    `DCS-05 // ALARM- & DIAGNOSEPROTOKOLL`,
  ];
  ctx.fillText(titles[screenIndex] ?? 'SCADA MONITOR', 16, 28);

  if (screenIndex === 0) {
    ctx.fillStyle = '#22c55e';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(`PWR ${Math.round(reactor.actualThermalPct)}%`, 20, 82);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`${reactor.thermalMw} / ${spec.maxThermalMw} MWth`, 20, 108);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(`OUT ${reactor.electricOutputMw} MW`, 250, 82);

    ctx.fillStyle = has('core_temperature')
      ? reactor.coreTempC >= spec.criticalTempC
        ? '#ef4444'
        : reactor.coreTempC >= spec.warningTempC
        ? '#f59e0b'
        : '#22c55e'
      : '#475569';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(
      has('core_temperature')
        ? `KERNTEMP: ${Math.round(reactor.coreTempC)} °C`
        : 'KERNTEMP: SENSOR GESPERRT',
      20,
      152
    );

    ctx.fillStyle = has('core_stress') ? '#f59e0b' : '#475569';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(
      has('core_stress')
        ? `KERNBELASTUNG: ${Math.round(reactor.coreStressPct)}%`
        : 'KERNBELASTUNG: SENSOR GESPERRT',
      20,
      184
    );

    ctx.fillStyle = has('reactor_stability') ? '#a78bfa' : '#475569';
    ctx.fillText(
      has('reactor_stability')
        ? `STABILITÄT: ${Math.round(reactor.stabilityPct)}%`
        : 'STABILITÄT: SENSOR GESPERRT',
      20,
      214
    );
  } else if (screenIndex === 1) {
    // Live Temperature & Output Trend Diagram
    if (has('core_temperature')) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const hist = reactor.historyTemp;
      for (let i = 0; i < hist.length; i++) {
        const px = 22 + (i / Math.max(1, hist.length - 1)) * (w - 44);
        const norm = Math.min(1, Math.max(0, (hist[i] - 40) / (spec.meltdownTempC - 40)));
        const py = h - 30 - norm * 145;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.font = '14px monospace';
      ctx.fillText(`TEMPERATURTREND (${Math.round(reactor.coreTempC)} °C)`, 22, 66);
    } else {
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 17px monospace';
      ctx.fillText('TEMPERATURTREND: SENSOR NICHT FREIGESCHALTET', 24, 96);
    }

    // Power output bars overlay
    ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
    const outHist = reactor.historyOutput;
    for (let i = 0; i < outHist.length; i++) {
      const bw = (w - 44) / outHist.length - 2;
      const bx = 22 + i * ((w - 44) / outHist.length);
      const bh = Math.min(80, (outHist[i] / Math.max(150, spec.maxThermalMw * 0.45)) * 80);
      ctx.fillRect(bx, h - 22 - bh, bw, bh);
    }
  } else if (screenIndex === 2) {
    // P&ID Multi-Loop Cooling Schematic
    ctx.strokeStyle =
      reactor.coolingState === 'critical_loss'
        ? '#ef4444'
        : reactor.coolingState === 'cavitation' || reactor.coolingState === 'degraded'
        ? '#f59e0b'
        : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(130, 92);
    ctx.lineTo(175, 92);
    ctx.moveTo(295, 92);
    ctx.lineTo(340, 92);
    ctx.stroke();

    ctx.strokeStyle = '#f59e0b';
    ctx.strokeRect(20, 58, 110, 66);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('PRIMÄR', 44, 82);
    ctx.fillText(`${Math.round(reactor.primaryLoopTempC)} °C`, 38, 108);

    ctx.strokeStyle = reactor.pumpActive ? '#22c55e' : '#ef4444';
    ctx.strokeRect(175, 58, 120, 66);
    ctx.fillText('PUMPEN', 208, 82);
    ctx.fillText(
      has('coolant_flow') ? `${reactor.primaryLoopFlowKgS} kg/s` : reactor.pumpActive ? 'EIN' : 'AUS',
      188,
      108
    );

    ctx.strokeStyle = reactor.tertiaryTowerLoadPct > 88 ? '#f59e0b' : '#2dd4bf';
    ctx.strokeRect(340, 58, 148, 66);
    ctx.fillText('TERTIÄR/TURM', 358, 82);
    ctx.fillText(`LAST ${reactor.tertiaryTowerLoadPct}%`, 372, 108);

    ctx.fillStyle = has('steam_pressure') ? '#eab308' : '#475569';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(
      has('steam_pressure')
        ? `SEKUNDÄR: ${reactor.secondaryLoopPressureBar.toFixed(1)} bar · KOND: ${reactor.condenserTempC}°C`
        : 'SEKUNDÄRDRUCK: GESPERRT',
      20,
      160
    );
    ctx.fillStyle =
      reactor.pumpCavitationPct >= 25
        ? '#f59e0b'
        : has('cooling_efficiency')
        ? '#38bdf8'
        : '#475569';
    ctx.fillText(
      reactor.pumpCavitationPct >= 25
        ? `KAVITATION: ${reactor.pumpCavitationPct}% · KÜHLUNG: ${reactor.coolingEfficiencyPct}%`
        : has('cooling_efficiency')
        ? `KÜHLZUSTAND: ${reactor.coolingState.toUpperCase()} (${reactor.coolingEfficiencyPct}%)`
        : 'KÜHLEFFIZIENZ: GESPERRT',
      20,
      192
    );
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      `FLUSS: ${Math.round(reactor.reservoirIntakeTempC)}°C · VENTIL ${Math.round(reactor.steamValvePct)}% · PUMPE ${Math.round(reactor.pumpSpeedPct)}%`,
      20,
      224
    );
  } else if (screenIndex === 3) {
    // Turbine, Generator & Grid Economics
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`NETZ-EXPORT: ${Math.round(state.totalElectricMw)} / ${state.gridCapacityMw} MW`, 20, 78);

    ctx.fillStyle = '#22c55e';
    ctx.fillText(`KAPITAL: $${Math.round(state.cash).toLocaleString('en-US')}`, 20, 112);

    ctx.fillStyle = '#eab308';
    ctx.fillText(`STROMPREIS: $${state.marketPricePerMwh}/MWh`, 20, 146);

    ctx.fillStyle = has('turbine_efficiency') ? '#e2e8f0' : '#475569';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(
      has('turbine_efficiency')
        ? `TURBINENGRAD: ${reactor.turbineEfficiencyPct}% (${Math.round(reactor.turbineRpm)} RPM)`
        : 'TURBINENGRAD: GESPERRT',
      20,
      186
    );
    ctx.fillStyle = has('generator_status') ? '#22c55e' : '#475569';
    ctx.fillText(
      has('generator_status')
        ? `GENERATOR: ${reactor.generatorEngaged ? '50.00 Hz SYNC' : 'OFFLINE'}`
        : 'GENERATORSTATUS: GESPERRT',
      20,
      218
    );
  } else {
    // 5-Stage Crisis Protocol & Active Rebuild
    const phaseInfo = CRISIS_PHASE_INFO[reactor.crisisPhase];
    const statusCol =
      reactor.crisisPhase >= 4
        ? '#ef4444'
        : reactor.crisisPhase >= 2
        ? '#f59e0b'
        : '#22c55e';
    ctx.fillStyle = statusCol;
    ctx.fillRect(18, 52, w - 36, 38);
    ctx.fillStyle = '#090d12';
    ctx.font = 'bold 19px monospace';
    ctx.fillText(phaseInfo.label.toUpperCase(), 28, 77);

    // 5-segment crisis progress bar
    for (let p = 1; p <= 5; p++) {
      const segX = 18 + (p - 1) * 96;
      ctx.fillStyle = p <= reactor.crisisPhase ? (p >= 4 ? '#ef4444' : p >= 2 ? '#f59e0b' : '#22c55e') : '#1e293b';
      ctx.fillRect(segX, 98, 90, 10);
    }

    ctx.fillStyle = reactor.crisisPhase >= 4 ? '#fca5a5' : '#f8fafc';
    ctx.font = '15px monospace';
    if (reactor.status === 'melted') {
      const stageTxt =
        reactor.rebuildStage === 'none'
          ? 'GEBÄUDE EINGESTÜRZT · WIEDERAUFBAU BEREIT'
          : `${REBUILD_STAGE_META[reactor.rebuildStage].title} (${Math.round(reactor.rebuildProgressPct)}%)`;
      ctx.fillText(stageTxt.slice(0, 48), 20, 136);
    } else if (!has('system_warnings')) {
      ctx.fillStyle = '#475569';
      ctx.fillText('WARNSYSTEM: NICHT INSTALLIERT', 20, 136);
    } else if (reactor.crisisPhase >= 2) {
      const etaTxt = reactor.crisisEtaSec > 0 ? ` · ETA ${reactor.crisisEtaSec}s` : ' · STABILISIEREND';
      ctx.fillText(`${(reactor.crisisCause ?? phaseInfo.shortLabel).slice(0, 32)}${etaTxt}`, 20, 136);
    } else {
      ctx.fillText('KEINE AKTIVEN STÖRUNGSMELDUNGEN', 20, 136);
    }

    ctx.fillStyle = has('maintenance_status') ? '#cbd5e1' : '#475569';
    ctx.fillText(
      has('maintenance_status')
        ? `ANLAGENZUSTAND: ${Math.round(reactor.maintenanceHealthPct)}% · NOTKÜHLUNG: ${reactor.emergencyCoolantSec > 0 ? 'AKTIV' : reactor.emergencyCoolantCooldownSec > 0 ? `CD ${Math.ceil(reactor.emergencyCoolantCooldownSec)}s` : 'BEREIT'}`
        : 'WARTUNGSSTATUS: GESPERRT',
      20,
      168
    );

    if (state.research.active) {
      const rSpec = RESEARCH_TECHS[state.research.active.techId];
      const pct = Math.min(100, Math.round((state.research.active.elapsedSec / state.research.active.totalSec) * 100));
      ctx.fillStyle = '#38bdf8';
      ctx.fillText(`FORSCHUNG: ${rSpec.name} (${pct}%)`, 20, 202);
    } else {
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`FORSCHUNG: ${state.research.completed.length}/12 TECHS ABGESCHLOSSEN`, 20, 202);
    }
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('WEITERE UPGRADES AN DER 3D-TAFEL RECHTS ->', 20, 232);
  }
}

/**
 * Interactive 3D Electronic Wall Touchscreen inside the Control Room (1024x512).
 * Returns exact UV hitboxes so clicking directly on the 3D screen triggers real upgrades & builds!
 */
export function drawControlUpgradeBoard(
  ctx: CanvasRenderingContext2D,
  state: SimulationState,
  activeTab: UpgradeBoardTab,
  hoveredHitboxId: string | null
): UpgradeBoardHitbox[] {
  const W = ctx.canvas.width; // 1024
  const H = ctx.canvas.height; // 512
  const hitboxes: UpgradeBoardHitbox[] = [];

  const registerBox = (
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    action: UpgradeBoardHitbox['action']
  ) => {
    hitboxes.push({
      id,
      uMin: x / W,
      uMax: (x + w) / W,
      vMin: 1 - (y + h) / H,
      vMax: 1 - y / H,
      label,
      action,
    });
  };

  // Frame & dark HMI backdrop
  ctx.fillStyle = '#070b12';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Top Header Bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(10, 10, W - 20, 56);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('ANLAGEN-UPGRADE & AUSBAU-TERMINAL', 24, 45);
  ctx.fillStyle = '#22c55e';
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(`KAPITAL: $${Math.round(state.cash).toLocaleString('en-US')}`, W - 24, 45);
  ctx.textAlign = 'left';

  // Category Tabs Row (y: 74..116)
  const tabs: { id: UpgradeBoardTab; label: string }[] = [
    { id: 'upgrades', label: 'ANLAGEN-UPGRADES' },
    { id: 'gauges', label: `MESSANZEIGEN (${state.unlockedGauges.length}/12)` },
    { id: 'reactors', label: `REAKTORBAU (${state.reactors.length}/6)` },
    { id: 'maintenance', label: 'WARTUNG & KERN' },
  ];

  tabs.forEach((t, idx) => {
    const bx = 18 + idx * 248;
    const by = 74;
    const bw = 238;
    const bh = 42;
    const isAct = activeTab === t.id;
    const isHov = hoveredHitboxId === `tab_${t.id}`;
    ctx.fillStyle = isAct ? '#f59e0b' : isHov ? '#1e293b' : '#111827';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = isAct ? '#fbbf24' : '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    ctx.fillStyle = isAct ? '#090d12' : '#e2e8f0';
    ctx.font = 'bold 15px monospace';
    ctx.fillText(t.label, bx + 14, by + 27);
    registerBox(`tab_${t.id}`, bx, by, bw, bh, `Tab: ${t.label}`, { kind: 'tab', tab: t.id });
  });

  // Content Grid (y: 128..496)
  if (activeTab === 'upgrades') {
    UPGRADE_SPECS.forEach((spec, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const bx = 18 + col * 248;
      const by = 132 + row * 182;
      const bw = 238;
      const bh = 170;

      const lvl = state.upgrades[spec.id];
      const isMax = lvl >= spec.maxLevel;
      const lockedByTech = isUpgradeTechLocked(state, spec.id);
      const cost = getUpgradeCost(spec, lvl === 0 ? 1 : lvl);
      const canBuy = !isMax && !lockedByTech && state.cash >= cost;
      const id = `upg_${spec.id}`;
      const isHov = hoveredHitboxId === id;

      ctx.fillStyle = isHov && canBuy ? '#1c2638' : '#0f1622';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = isMax ? '#10b981' : lockedByTech ? '#7c3aed' : canBuy ? '#f59e0b' : '#263244';
      ctx.lineWidth = isHov ? 3 : 2;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 15px monospace';
      ctx.fillText(spec.name.slice(0, 22), bx + 10, by + 26);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`STUFE ${lvl}/${spec.maxLevel}`, bx + 10, by + 50);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.fillText(spec.description.slice(0, 30), bx + 10, by + 74);
      ctx.fillText(spec.description.slice(30, 60), bx + 10, by + 90);

      // Action button
      ctx.fillStyle = isMax
        ? '#064e3b'
        : lockedByTech
        ? '#2e1065'
        : canBuy
        ? '#f59e0b'
        : '#1e2530';
      ctx.fillRect(bx + 10, by + 118, bw - 20, 40);
      ctx.fillStyle = canBuy ? '#090d12' : lockedByTech ? '#d8b4fe' : isMax ? '#6ee7b7' : '#64748b';
      ctx.font = 'bold 14px monospace';
      const btnText = isMax
        ? 'MAXIMAL AUSGEBAUT'
        : lockedByTech && spec.requiredTech
        ? `FORSCHUNG: ${RESEARCH_TECHS[spec.requiredTech].name.slice(0, 14)}`
        : `KAUFEN $${cost.toLocaleString('en-US')}`;
      ctx.fillText(btnText, bx + 18, by + 144);

      registerBox(id, bx, by, bw, bh, `${spec.name} ausbauen ($${cost.toLocaleString('en-US')})`, {
        kind: 'buy_upgrade',
        key: spec.id,
      });
    });
  } else if (activeTab === 'gauges') {
    ALL_GAUGE_IDS.forEach((gId, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const bx = 18 + col * 248;
      const by = 130 + row * 122;
      const bw = 238;
      const bh = 112;

      const spec = GAUGE_SPECS[gId];
      const owned = state.unlockedGauges.includes(gId);
      const techLocked = isGaugeTechLocked(state, gId);
      const canBuy = !owned && !techLocked && state.cash >= spec.cost;
      const id = `gauge_${gId}`;
      const isHov = hoveredHitboxId === id;

      ctx.fillStyle = isHov && canBuy ? '#1c2638' : '#0f1622';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = owned ? '#10b981' : techLocked ? '#7c3aed' : canBuy ? '#f59e0b' : '#263244';
      ctx.lineWidth = isHov ? 3 : 2;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(spec.label.slice(0, 22), bx + 10, by + 24);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.fillText(spec.shortLabel, bx + 10, by + 44);

      ctx.fillStyle = owned ? '#064e3b' : techLocked ? '#2e1065' : canBuy ? '#f59e0b' : '#1e2530';
      ctx.fillRect(bx + 10, by + 64, bw - 20, 36);
      ctx.fillStyle = canBuy ? '#090d12' : owned ? '#6ee7b7' : techLocked ? '#d8b4fe' : '#64748b';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(
        owned
          ? 'AKTIV IM PULT'
          : techLocked
          ? 'SCADA-FORSCHUNG NOETIG'
          : `KAUFEN $${spec.cost.toLocaleString('en-US')}`,
        bx + 16,
        by + 87
      );

      registerBox(id, bx, by, bw, bh, `${spec.label} installieren`, { kind: 'buy_gauge', gaugeId: gId });
    });
  } else if (activeTab === 'reactors') {
    const occupiedPads = new Set(state.reactors.map((r) => r.padIndex));
    const nextPad = [0, 1, 2, 3, 4, 5].find((p) => !occupiedPads.has(p));

    ALL_REACTOR_TYPES.forEach((rt, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = 18 + col * 332;
      const by = 132 + row * 182;
      const bw = 320;
      const bh = 170;

      const spec = REACTOR_SPECS[rt];
      const unlocked = state.unlockedReactors.includes(rt);
      const canBuild = unlocked && nextPad !== undefined && state.cash >= spec.buildCost;
      const id = `build_${rt}`;
      const isHov = hoveredHitboxId === id;

      ctx.fillStyle = isHov && canBuild ? '#1c2638' : '#0f1622';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = !unlocked ? '#7c3aed' : canBuild ? '#f59e0b' : '#263244';
      ctx.lineWidth = isHov ? 3 : 2;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 17px monospace';
      ctx.fillText(`${spec.shortLabel} (${Math.round(spec.maxThermalMw * spec.baseEfficiency)} MW)`, bx + 12, by + 28);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px monospace';
      ctx.fillText(spec.name.slice(0, 38), bx + 12, by + 50);
      ctx.fillText(spec.description.slice(0, 42), bx + 12, by + 72);
      ctx.fillText(spec.description.slice(42, 84), bx + 12, by + 88);

      ctx.fillStyle = !unlocked ? '#2e1065' : canBuild ? '#f59e0b' : '#1e2530';
      ctx.fillRect(bx + 12, by + 116, bw - 24, 42);
      ctx.fillStyle = canBuild ? '#090d12' : !unlocked ? '#d8b4fe' : '#64748b';
      ctx.font = 'bold 14px monospace';
      const text = !unlocked
        ? 'IN FORSCHUNGSINSTITUTION FREISCHALTEN'
        : nextPad === undefined
        ? 'ALLE 6 BAUPLÄTZE BELEGT'
        : `AUF FELD ${nextPad + 1} BAUEN ($${spec.buildCost.toLocaleString('en-US')})`;
      ctx.fillText(text.slice(0, 34), bx + 18, by + 142);

      if (nextPad !== undefined) {
        registerBox(id, bx, by, bw, bh, `${spec.shortLabel} auf Feld ${nextPad + 1} bauen`, {
          kind: 'build_reactor',
          typeId: rt,
          padIndex: nextPad,
        });
      }
    });
  } else {
    // Maintenance & Core Upgrades for built blocks
    state.reactors.forEach((r, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = 18 + col * 332;
      const by = 132 + row * 182;
      const bw = 320;
      const bh = 170;

      const spec = REACTOR_SPECS[r.typeId];
      const isMelted = r.status === 'melted';
      const repairCost = isMelted ? Math.round(spec.buildCost * 0.65) : Math.round((100 - r.maintenanceHealthPct) * 240);
      const coreCost = Math.round(spec.buildCost * 0.45 * r.upgradeLevel);

      ctx.fillStyle = isMelted ? '#280d12' : '#0f1622';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = isMelted ? '#ef4444' : r.uid === state.selectedReactorUid ? '#f59e0b' : '#263244';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(`${r.name} · Lv ${r.upgradeLevel}`, bx + 12, by + 28);
      ctx.fillStyle = isMelted ? '#fca5a5' : '#38bdf8';
      ctx.font = '13px monospace';
      ctx.fillText(`Zustand: ${Math.round(r.maintenanceHealthPct)}% · ${r.electricOutputMw} MW`, bx + 12, by + 50);

      // Select button
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx + 12, by + 64, bw - 24, 30);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(
        r.uid === state.selectedReactorUid ? 'AKTIV IM PULT AUSGEWÄHLT' : 'BLOCK IM PULT AUSWÄHLEN',
        bx + 18,
        by + 84
      );
      registerBox(`sel_${r.uid}`, bx + 12, by + 64, bw - 24, 30, `${r.name} auswählen`, {
        kind: 'select_reactor',
        reactorUid: r.uid,
      });

      // Repair / 4-Stage Rebuild button
      const nextStage = r.rebuildStage === 'none' ? 'demolish' : r.rebuildStage;
      const stageCost = r.rebuildProgressPct > 0 ? 0 : getRebuildStageCost(spec, nextStage);
      const dispCost = isMelted ? stageCost : repairCost;
      const canRep = isMelted
        ? !r.rebuildActive && state.cash >= stageCost
        : state.cash >= repairCost && r.maintenanceHealthPct < 98;
      ctx.fillStyle = isMelted
        ? r.rebuildActive
          ? '#d97706'
          : canRep
          ? '#dc2626'
          : '#3f1d24'
        : canRep
        ? '#0284c7'
        : '#1e2530';
      ctx.fillRect(bx + 12, by + 104, isMelted ? bw - 24 : 144, 52);
      ctx.fillStyle = canRep || r.rebuildActive ? '#ffffff' : '#64748b';
      ctx.font = 'bold 12px monospace';
      if (isMelted) {
        const labelTxt = r.rebuildActive
          ? `${REBUILD_STAGE_META[nextStage].title.slice(0, 24)} (${Math.round(r.rebuildProgressPct)}%)`
          : `BAUPHASE STARTEN: ${REBUILD_STAGE_META[nextStage].title.slice(0, 18)}`;
        ctx.fillText(labelTxt, bx + 18, by + 126);
        ctx.fillText(
          r.rebuildActive ? 'BAUARBEITEN LAUFEN IN 3D-WELT...' : `KOSTEN: $${dispCost.toLocaleString('en-US')} (AUTO-KETTE)`,
          bx + 18,
          by + 144
        );
      } else {
        ctx.fillText('WARTEN', bx + 18, by + 126);
        ctx.fillText(`$${dispCost.toLocaleString('en-US')}`, bx + 18, by + 144);
      }
      registerBox(`rep_${r.uid}`, bx + 12, by + 104, isMelted ? bw - 24 : 144, 52, `${r.name} warten/wiederaufbauen`, {
        kind: 'repair_reactor',
        reactorUid: r.uid,
      });

      // Core Upgrade button
      if (!isMelted) {
        const canCore = r.upgradeLevel < 3 && state.cash >= coreCost;
        ctx.fillStyle = canCore ? '#f59e0b' : '#1e2530';
        ctx.fillRect(bx + 164, by + 104, 144, 52);
        ctx.fillStyle = canCore ? '#090d12' : '#64748b';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(r.upgradeLevel >= 3 ? 'MAX LV 3' : 'KERN-UPGRADE', bx + 170, by + 126);
        ctx.fillText(r.upgradeLevel >= 3 ? '---' : `$${coreCost.toLocaleString('en-US')}`, bx + 170, by + 144);
        registerBox(`core_${r.uid}`, bx + 164, by + 104, 144, 52, `${r.name} Kern-Upgrade`, {
          kind: 'core_upgrade',
          reactorUid: r.uid,
        });
      }
    });
  }

  return hitboxes;
}

export function drawResearchTerminalScreen(ctx: CanvasRenderingContext2D, state: SimulationState) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = '#050b14';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = '#0c192c';
  ctx.fillRect(8, 8, w - 16, 44);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('NUKLEAR-FORSCHUNGSINSTITUT // TERMINAL', 20, 37);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`ERFORSCHTE TECHNOLOGIEN: ${state.research.completed.length} / 12`, 22, 86);

  if (state.research.active) {
    const spec = RESEARCH_TECHS[state.research.active.techId];
    const pct = Math.min(1, state.research.active.elapsedSec / state.research.active.totalSec);
    ctx.fillStyle = '#f59e0b';
    ctx.fillText(`AKTIV: ${spec.name}`, 22, 126);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(22, 142, w - 44, 28);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(24, 144, Math.max(8, (w - 48) * pct), 24);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`${Math.round(pct * 100)}%`, 28, 163);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('KEIN LAUFENDES PROJEKT — [E] ODER KLICK FÜR FORSCHUNGSBAUM', 22, 132);
  }

  ctx.fillStyle = '#38bdf8';
  ctx.font = '15px monospace';
  ctx.fillText('BEREICHE: REAKTOR | KÜHLUNG | ENERGIE | AUTOMATISIERUNG', 22, 214);
}

export function createDialFaceTexture(title: string, unit: string, dangerStartFraction = 0.72): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#12161d';
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.stroke();

  const startA = Math.PI * 0.75;
  const endA = Math.PI * 2.25;
  const dangerA = startA + (endA - startA) * dangerStartFraction;

  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 92, startA, dangerA);
  ctx.stroke();

  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 92, dangerA, endA);
  ctx.stroke();

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const a = startA + ((endA - startA) * i) / 10;
    const x1 = 128 + Math.cos(a) * 78;
    const y1 = 128 + Math.sin(a) * 78;
    const x2 = 128 + Math.cos(a) * 96;
    const y2 = 128 + Math.sin(a) * 96;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 174);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px monospace';
  ctx.fillText(unit, 128, 198);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getGaugeLabel(id: GaugeId): string {
  return GAUGE_SPECS[id].shortLabel;
}

export function drawRebuildSitePost(
  ctx: CanvasRenderingContext2D,
  reactor: ReactorInstance,
  cash: number
) {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.fillStyle = '#090e17';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = reactor.rebuildActive ? '#f59e0b' : '#ef4444';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.fillStyle = reactor.rebuildActive ? '#78350f' : '#7f1d1d';
  ctx.fillRect(8, 8, w - 16, 42);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(`BAUSTELLE // ${reactor.name.toUpperCase()}`, 18, 36);

  const stage = reactor.rebuildStage === 'none' ? 'demolish' : reactor.rebuildStage;
  const meta = REBUILD_STAGE_META[stage];
  const cost = reactor.rebuildProgressPct > 0 ? 0 : getRebuildStageCost(REACTOR_SPECS[reactor.typeId], stage);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(meta.title, 18, 84);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '14px monospace';
  ctx.fillText(meta.subtitle.slice(0, 48), 18, 112);

  // Progress bar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(18, 134, w - 36, 28);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(20, 136, Math.max(4, ((w - 40) * reactor.rebuildProgressPct) / 100), 24);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`${Math.round(reactor.rebuildProgressPct)}%`, 26, 154);

  // Action prompt
  ctx.fillStyle = reactor.rebuildActive ? '#064e3b' : cash >= cost ? '#f59e0b' : '#3f1d24';
  ctx.fillRect(18, 182, w - 36, 52);
  ctx.fillStyle = reactor.rebuildActive ? '#6ee7b7' : cash >= cost ? '#090d12' : '#fca5a5';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(
    reactor.rebuildActive
      ? 'WIEDERAUFBAU AKTIV — ARBEITEN LAUFEN...'
      : `[E / KLICK] PHASE STARTEN ($${cost.toLocaleString('en-US')})`,
    26,
    214
  );
}

