import * as THREE from 'three';
import type { ReactorInstance } from '../sim/types';
import { REACTOR_PAD_POSITIONS } from './models';
import type { ProceduralTextureSet } from './textures';

function addPipeRunWithFlangesAndSupports(
  parent: THREE.Group,
  points: THREE.Vector3[],
  radius: number,
  pipeMat: THREE.Material,
  flangeMat: THREE.Material,
  supportMat: THREE.Material,
  valveMat: THREE.Material,
  addValveAtIndex = -1
) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.08);
  const tubeGeo = new THREE.TubeGeometry(curve, Math.max(10, points.length * 4), radius, 6, false);
  const pipeMesh = new THREE.Mesh(tubeGeo, pipeMat);
  pipeMesh.castShadow = true;
  pipeMesh.receiveShadow = true;
  parent.add(pipeMesh);

  // Add bolted flange rings & grounded concrete/steel pipe rack stanchions along the route
  const flangeGeo = new THREE.CylinderGeometry(radius * 1.38, radius * 1.38, 0.16, 6);
  const ringCount = Math.max(2, points.length + 1);
  for (let i = 0; i < ringCount; i++) {
    const t = i / (ringCount - 1);
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);

    const flange = new THREE.Mesh(flangeGeo, flangeMat);
    flange.position.copy(pos);
    flange.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    parent.add(flange);

    // Concrete saddle / steel H-support down to y=0 wherever pipe runs outdoors above ground
    if (i > 0 && i < ringCount - 1 && pos.y > 0.6) {
      const legH = pos.y - radius * 0.5;
      const stanchion = new THREE.Mesh(new THREE.BoxGeometry(0.32, legH, 0.32), supportMat);
      stanchion.position.set(pos.x, legH * 0.5, pos.z);
      stanchion.castShadow = true;
      parent.add(stanchion);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.7), supportMat);
      foot.position.set(pos.x, 0.09, pos.z);
      parent.add(foot);
    }
  }

  // Optional isolation gate valve handwheel at specified bend/midpoint
  if (addValveAtIndex >= 0 && addValveAtIndex < points.length) {
    const vp = points[addValveAtIndex];
    const bonnet = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.75, radius * 1.8, 6), flangeMat);
    bonnet.position.set(vp.x, vp.y + radius * 1.1, vp.z);
    parent.add(bonnet);

    const wheel = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.15, radius * 0.22, 5, 8), valveMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(vp.x, vp.y + radius * 2.05, vp.z);
    parent.add(wheel);
  }
}

export function rebuildPlantPipeNetwork(
  pipeGroup: THREE.Group,
  reactors: ReactorInstance[],
  activeTowerPositions: THREE.Vector3[],
  textures: ProceduralTextureSet
) {
  while (pipeGroup.children.length > 0) {
    const child = pipeGroup.children.pop()!;
    if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
  }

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

  // 1. Main Spine Pipe Rack along Z = -8 (elevated steel beam header from X = -24 to X = +24)
  const rackBeam = new THREE.Mesh(new THREE.BoxGeometry(52, 0.28, 1.8), flangeMat);
  rackBeam.position.set(0, 3.6, -8.5);
  pipeGroup.add(rackBeam);
  for (let rx = -24; rx <= 24; rx += 8) {
    for (const rz of [-9.2, -7.8]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 3.6, 0.26), supportMat);
      col.position.set(rx, 1.8, rz);
      col.castShadow = true;
      pipeGroup.add(col);
    }
  }

  // 2. Cold Feed Main Header from Pump House (-24, 0, 4) -> Spine (-24, 2.2, -8.5)
  addPipeRunWithFlangesAndSupports(
    pipeGroup,
    [
      new THREE.Vector3(-25.5, 2.4, -2.0),
      new THREE.Vector3(-25.5, 2.4, -8.5),
      new THREE.Vector3(21, 2.4, -8.5),
    ],
    0.42,
    coldWaterMat,
    flangeMat,
    supportMat,
    valveMat,
    1
  );

  // 3. Per-reactor High-Pressure Steam Main -> Turbine Hall + Cold Feed Branch from Spine
  reactors.forEach((r, idx) => {
    const pad = REACTOR_PAD_POSITIONS[r.padIndex];
    const rx = pad[0];
    const rz = pad[2];

    // Cold Coolant Supply from Spine (-8.5) into Reactor West/South intake manifold
    addPipeRunWithFlangesAndSupports(
      pipeGroup,
      [
        new THREE.Vector3(rx - 4.2, 2.4, -8.5),
        new THREE.Vector3(rx - 4.2, 2.4, rz + 7.2),
        new THREE.Vector3(rx - 4.2, 2.4, rz + 4.5),
      ],
      0.34,
      coldWaterMat,
      flangeMat,
      supportMat,
      valveMat,
      1
    );

    // Hot Steam Main from Reactor East/South flange into Turbine Hall Steam Header (z = -2.5)
    const entryX = -6 + (idx % 3) * 6;
    addPipeRunWithFlangesAndSupports(
      pipeGroup,
      [
        new THREE.Vector3(rx + 4.2, 4.1, rz + 4.5),
        new THREE.Vector3(rx + 4.2, 4.1, -8.5),
        new THREE.Vector3(entryX, 4.1, -8.5),
        new THREE.Vector3(entryX, 4.1, -2.2),
      ],
      0.46,
      steamMat,
      flangeMat,
      supportMat,
      valveMat,
      2
    );
  });

  // 4. Condenser Circulating Water Mains: Turbine Hall <-> Active Cooling Towers <-> Pump House
  activeTowerPositions.forEach((tPos) => {
    const sideX = tPos.x < 0 ? -15.0 : 15.0;
    const midX = tPos.x < 0 ? -28.0 : 28.0;
    addPipeRunWithFlangesAndSupports(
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
      1
    );
  });
}
