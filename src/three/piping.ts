import * as THREE from 'three';
import type { CoolingState, ReactorInstance } from '../sim/types';
import { REACTOR_PAD_POSITIONS } from './models';
import type { ProceduralTextureSet } from './textures';

const _upVec = new THREE.Vector3(0, 1, 0);

export interface AnimatedPipeFlowNode {
  reactorUid: string | null; // null = shared site header
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  phaseOffset: number;
  kind: 'cold' | 'steam' | 'condenser';
}

export interface PipeNetworkHandles {
  flowNodes: AnimatedPipeFlowNode[];
  reactorMaterials: Map<
    string,
    {
      coldMat: THREE.MeshStandardMaterial;
      steamMat: THREE.MeshStandardMaterial;
      rupturePoint: THREE.Vector3 | null;
    }
  >;
  disposeList: Array<{ dispose: () => void }>;
}

function addPipeRunWithFlangesAndSupports(
  parent: THREE.Group,
  points: THREE.Vector3[],
  radius: number,
  pipeMat: THREE.Material,
  flangeMat: THREE.Material,
  supportMat: THREE.Material,
  valveMat: THREE.Material,
  disposeList: Array<{ dispose: () => void }>,
  addValveAtIndex = -1
): THREE.CatmullRomCurve3 {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.08);
  const tubeGeo = new THREE.TubeGeometry(curve, Math.max(10, points.length * 4), radius, 7, false);
  disposeList.push(tubeGeo);
  const pipeMesh = new THREE.Mesh(tubeGeo, pipeMat);
  pipeMesh.castShadow = true;
  pipeMesh.receiveShadow = true;
  parent.add(pipeMesh);

  // Add bolted flange rings & grounded concrete/steel pipe rack stanchions along the route
  const flangeGeo = new THREE.CylinderGeometry(radius * 1.38, radius * 1.38, 0.16, 7);
  disposeList.push(flangeGeo);
  const ringCount = Math.max(2, points.length + 1);
  for (let i = 0; i < ringCount; i++) {
    const t = i / (ringCount - 1);
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);

    const flange = new THREE.Mesh(flangeGeo, flangeMat);
    flange.position.copy(pos);
    flange.quaternion.setFromUnitVectors(_upVec, tan);
    parent.add(flange);

    // Concrete saddle / steel H-support down to y=0 wherever pipe runs outdoors above ground
    if (i > 0 && i < ringCount - 1 && pos.y > 0.6) {
      const legH = pos.y - radius * 0.5;
      const stanchionGeo = new THREE.BoxGeometry(0.32, legH, 0.32);
      const footGeo = new THREE.BoxGeometry(0.7, 0.18, 0.7);
      disposeList.push(stanchionGeo, footGeo);

      const stanchion = new THREE.Mesh(stanchionGeo, supportMat);
      stanchion.position.set(pos.x, legH * 0.5, pos.z);
      stanchion.castShadow = true;
      parent.add(stanchion);

      const foot = new THREE.Mesh(footGeo, supportMat);
      foot.position.set(pos.x, 0.09, pos.z);
      parent.add(foot);
    }
  }

  // Optional isolation gate valve handwheel at specified bend/midpoint
  if (addValveAtIndex >= 0 && addValveAtIndex < points.length) {
    const vp = points[addValveAtIndex];
    const bonnetGeo = new THREE.CylinderGeometry(radius * 0.55, radius * 0.75, radius * 1.8, 7);
    const wheelGeo = new THREE.TorusGeometry(radius * 1.15, 0.22 * radius, 5, 8);
    disposeList.push(bonnetGeo, wheelGeo);

    const bonnet = new THREE.Mesh(bonnetGeo, flangeMat);
    bonnet.position.set(vp.x, vp.y + radius * 1.1, vp.z);
    parent.add(bonnet);

    const wheel = new THREE.Mesh(wheelGeo, valveMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(vp.x, vp.y + radius * 2.05, vp.z);
    parent.add(wheel);
  }

  return curve;
}

export function rebuildPlantPipeNetwork(
  pipeGroup: THREE.Group,
  reactors: ReactorInstance[],
  activeTowerPositions: THREE.Vector3[],
  textures: ProceduralTextureSet,
  prevHandles?: PipeNetworkHandles
): PipeNetworkHandles {
  while (pipeGroup.children.length > 0) {
    pipeGroup.children.pop();
  }
  if (prevHandles) {
    for (const d of prevHandles.disposeList) {
      d.dispose();
    }
  }

  const disposeList: Array<{ dispose: () => void }> = [];
  const flowNodes: AnimatedPipeFlowNode[] = [];
  const reactorMaterials: PipeNetworkHandles['reactorMaterials'] = new Map();

  const steamMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    map: textures.steelMap,
    roughness: 0.34,
    metalness: 0.82,
    flatShading: true,
  });
  const coldWaterMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.44,
    metalness: 0.5,
    flatShading: true,
  });
  const condenserMat = new THREE.MeshStandardMaterial({
    color: 0x0f766e,
    roughness: 0.48,
    metalness: 0.48,
    flatShading: true,
  });
  const flangeMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.8,
    flatShading: true,
  });
  const supportMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    map: textures.concreteMap,
    roughness: 0.88,
    flatShading: true,
  });
  const valveMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.35,
    metalness: 0.5,
    flatShading: true,
  });
  const flowColdGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const flowSteamGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe2e8f0,
    emissiveIntensity: 0.6,
    roughness: 0.3,
  });
  const flowCondenserGlowMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });
  const flowSphereGeo = new THREE.SphereGeometry(0.24, 8, 8);
  disposeList.push(
    steamMat,
    coldWaterMat,
    condenserMat,
    flangeMat,
    supportMat,
    valveMat,
    flowColdGlowMat,
    flowSteamGlowMat,
    flowCondenserGlowMat,
    flowSphereGeo
  );

  // 1. Main Spine Pipe Rack along Z = -8.5 (elevated steel beam header from X = -24 to X = +24)
  const rackBeamGeo = new THREE.BoxGeometry(52, 0.28, 1.8);
  const colGeo = new THREE.BoxGeometry(0.26, 3.6, 0.26);
  disposeList.push(rackBeamGeo, colGeo);

  const rackBeam = new THREE.Mesh(rackBeamGeo, flangeMat);
  rackBeam.position.set(0, 3.6, -8.5);
  pipeGroup.add(rackBeam);
  for (let rx = -24; rx <= 24; rx += 8) {
    for (const rz of [-9.2, -7.8]) {
      const col = new THREE.Mesh(colGeo, supportMat);
      col.position.set(rx, 1.8, rz);
      col.castShadow = true;
      pipeGroup.add(col);
    }
  }

  // 2. Cold Feed Main Header cleanly anchored at Pump House north wall flange (-25.5, 2.4, -3.0) -> Spine
  const mainColdCurve = addPipeRunWithFlangesAndSupports(
    pipeGroup,
    [
      new THREE.Vector3(-25.5, 2.4, -3.0),
      new THREE.Vector3(-25.5, 2.4, -8.5),
      new THREE.Vector3(21, 2.4, -8.5),
    ],
    0.42,
    coldWaterMat,
    flangeMat,
    supportMat,
    valveMat,
    disposeList,
    1
  );
  for (let i = 0; i < 4; i++) {
    const marker = new THREE.Mesh(flowSphereGeo, flowColdGlowMat);
    marker.scale.setScalar(1.35);
    pipeGroup.add(marker);
    flowNodes.push({
      reactorUid: null,
      mesh: marker,
      curve: mainColdCurve,
      phaseOffset: i / 4,
      kind: 'cold',
    });
  }

  // 3. Per-reactor High-Pressure Steam Main -> Turbine Hall + Cold Feed Branch from Spine
  // Terminates cleanly at exterior bulkhead sleeves (rz + 6.5) or ruptures if building is destroyed
  reactors.forEach((r, idx) => {
    const pad = REACTOR_PAD_POSITIONS[r.padIndex];
    const rx = pad[0];
    const rz = pad[2];

    const isRuined = r.status === 'melted' && (r.rebuildStage === 'none' || r.rebuildStage === 'demolish' || r.rebuildStage === 'clear_debris');
    const rColdMat = new THREE.MeshStandardMaterial({
      color: isRuined ? 0x26292e : 0x0284c7,
      roughness: isRuined ? 0.85 : 0.42,
      metalness: isRuined ? 0.35 : 0.55,
      flatShading: true,
    });
    const rSteamMat = new THREE.MeshStandardMaterial({
      color: isRuined ? 0x2f3339 : 0xd1d5db,
      map: isRuined ? undefined : textures.steelMap,
      roughness: isRuined ? 0.85 : 0.34,
      metalness: isRuined ? 0.4 : 0.82,
      flatShading: true,
    });
    const rColdFlowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
    });
    disposeList.push(rColdMat, rSteamMat, rColdFlowMat);

    // Ruined reactors have sheared pipe stumps stopping at rz + 8.6 rather than intact wall connections
    const endZ = isRuined ? rz + 8.8 : rz + 6.5;
    const endYCold = isRuined ? 1.15 : 2.4;
    const endYHot = isRuined ? 2.1 : 4.1;

    const coldBranchCurve = addPipeRunWithFlangesAndSupports(
      pipeGroup,
      [
        new THREE.Vector3(rx - 4.2, 2.4, -8.5),
        new THREE.Vector3(rx - 4.2, 2.4, rz + 10.2),
        new THREE.Vector3(rx - 4.2, endYCold, endZ),
      ],
      0.34,
      rColdMat,
      flangeMat,
      supportMat,
      valveMat,
      disposeList,
      1
    );

    const entryX = -6 + (idx % 3) * 6;
    const steamBranchCurve = addPipeRunWithFlangesAndSupports(
      pipeGroup,
      [
        new THREE.Vector3(rx + 4.2, endYHot, endZ),
        new THREE.Vector3(rx + 4.2, 4.1, -8.5),
        new THREE.Vector3(entryX, 4.1, -8.5),
        new THREE.Vector3(entryX, 4.1, -2.5),
      ],
      0.46,
      rSteamMat,
      flangeMat,
      supportMat,
      valveMat,
      disposeList,
      2
    );

    if (!isRuined) {
      // Bulkhead wall penetration collars flush at south exterior reactor wall (rz + 6.5)
      const collarGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.36, 8);
      disposeList.push(collarGeo);

      const coldCollar = new THREE.Mesh(collarGeo, flangeMat);
      coldCollar.rotation.x = Math.PI / 2;
      coldCollar.position.set(rx - 4.2, 2.4, rz + 6.55);
      pipeGroup.add(coldCollar);

      const hotCollar = new THREE.Mesh(collarGeo, flangeMat);
      hotCollar.rotation.x = Math.PI / 2;
      hotCollar.position.set(rx + 4.2, 4.1, rz + 6.55);
      pipeGroup.add(hotCollar);

      for (let i = 0; i < 2; i++) {
        const cPulse = new THREE.Mesh(flowSphereGeo, rColdFlowMat);
        cPulse.scale.setScalar(1.1);
        pipeGroup.add(cPulse);
        flowNodes.push({
          reactorUid: r.uid,
          mesh: cPulse,
          curve: coldBranchCurve,
          phaseOffset: i / 2,
          kind: 'cold',
        });

        const sPulse = new THREE.Mesh(flowSphereGeo, flowSteamGlowMat);
        sPulse.scale.setScalar(1.25);
        pipeGroup.add(sPulse);
        flowNodes.push({
          reactorUid: r.uid,
          mesh: sPulse,
          curve: steamBranchCurve,
          phaseOffset: i / 2,
          kind: 'steam',
        });
      }
    }

    reactorMaterials.set(r.uid, {
      coldMat: rColdMat,
      steamMat: rSteamMat,
      rupturePoint: isRuined ? new THREE.Vector3(rx - 4.2, 1.35, rz + 8.8) : null,
    });
  });

  // 4. Condenser Circulating Water Mains: Turbine Hall <-> Active Cooling Towers
  activeTowerPositions.forEach((tPos) => {
    const sideX = tPos.x < 0 ? -15.0 : 15.0;
    const midX = tPos.x < 0 ? -28.0 : 28.0;
    const condCurve = addPipeRunWithFlangesAndSupports(
      pipeGroup,
      [
        new THREE.Vector3(sideX, 1.5, 1.2),
        new THREE.Vector3(midX, 1.5, 1.2),
        new THREE.Vector3(midX, 1.5, tPos.z + 8.5),
        new THREE.Vector3(tPos.x + (tPos.x < 0 ? 7.8 : -7.8), 1.5, tPos.z + 6.0),
      ],
      0.56,
      condenserMat,
      flangeMat,
      supportMat,
      valveMat,
      disposeList,
      1
    );

    for (let i = 0; i < 2; i++) {
      const pulse = new THREE.Mesh(flowSphereGeo, flowCondenserGlowMat);
      pulse.scale.setScalar(1.4);
      pipeGroup.add(pulse);
      flowNodes.push({
        reactorUid: null,
        mesh: pulse,
        curve: condCurve,
        phaseOffset: i / 2,
        kind: 'condenser',
      });
    }
  });

  return { flowNodes, reactorMaterials, disposeList };
}

export function getCoolingLoopHex(coolingState: CoolingState): number {
  switch (coolingState) {
    case 'optimal':
      return 0x0284c7;
    case 'strained':
      return 0x0ea5e9;
    case 'cavitation':
      return 0xf59e0b;
    case 'degraded':
      return 0xf97316;
    case 'critical_loss':
      return 0xef4444;
    case 'offline':
    default:
      return 0x475569;
  }
}
