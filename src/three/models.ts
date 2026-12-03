import * as THREE from 'three';
import type { GaugeId, ReactorTypeId } from '../sim/types';
import { ALL_GAUGE_IDS, GAUGE_SPECS, REACTOR_SPECS } from '../sim/catalog';
import { createDialFaceTexture, createSignTexture, type ProceduralTextureSet } from './textures';
import { buildInteractiveDoor, type ColliderBox, type DoorHandle, type WalkableFloor } from './doors';

export interface ReactorVisualHandle {
  group: THREE.Group;
  coreProceduralGroup: THREE.Group;
  coreCadGroup: THREE.Group;
  beaconLight: THREE.Mesh;
  intactRoofGroup: THREE.Group;
  damageGroup: THREE.Group;
  cherenkovMat: THREE.MeshStandardMaterial;
  corePointLight?: THREE.PointLight;
  shockwaveRing: THREE.Mesh;
}

export interface ControlRoomVisualHandle {
  group: THREE.Group;
  powerDialMesh: THREE.Object3D;
  pumpSwitchMesh: THREE.Object3D;
  valveWheelMesh: THREE.Object3D;
  turbineSwitchMesh: THREE.Object3D;
  genSwitchMesh: THREE.Object3D;
  scramButtonMesh: THREE.Object3D;
  screenTextures: THREE.CanvasTexture[];
  screenContexts: CanvasRenderingContext2D[];
  upgradeScreenMesh: THREE.Mesh;
  upgradeScreenTex: THREE.CanvasTexture;
  upgradeScreenCtx: CanvasRenderingContext2D;
  dialNeedles: Map<GaugeId, THREE.Object3D>;
  dialCovers: Map<GaugeId, THREE.Object3D>;
  warningLamps: THREE.Mesh[];
  dioramaAnchor: THREE.Group;
  interactables: THREE.Object3D[];
}

export interface ResearchInstituteHandle {
  group: THREE.Group;
  screenTex: THREE.CanvasTexture;
  screenCtx: CanvasRenderingContext2D;
  serverLeds: THREE.MeshStandardMaterial[];
  vitrineAnchor: THREE.Group;
  interactables: THREE.Object3D[];
}

export const REACTOR_PAD_POSITIONS: [number, number, number][] = [
  [-20, 0, -18],
  [0, 0, -20],
  [20, 0, -18],
  [-20, 0, -40],
  [0, 0, -42],
  [20, 0, -40],
];

export const CONTROL_ROOM_WORLD_POS = new THREE.Vector3(0, 0, 23);
export const TURBINE_HALL_WORLD_POS = new THREE.Vector3(0, 0, 4);
export const PUMP_HOUSE_WORLD_POS = new THREE.Vector3(-28, 0, 4);
export const RESEARCH_INSTITUTE_WORLD_POS = new THREE.Vector3(29, 0, 14);

function addContactShadow(group: THREE.Group, tex: THREE.CanvasTexture, rx: number, rz: number) {
  const geo = new THREE.PlaneGeometry(rx, rz);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  group.add(mesh);
}

function addYellowRailing(
  group: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  baseY: number,
  railMat: THREE.Material
) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < 0.2) return;
  const cx = (x1 + x2) * 0.5;
  const cz = (z1 + z2) * 0.5;
  const ang = Math.atan2(x2 - x1, z2 - z1);

  for (const h of [0.55, 1.05]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), railMat);
    bar.rotation.x = Math.PI / 2;
    bar.rotation.z = -ang;
    bar.position.set(cx, baseY + h, cz);
    group.add(bar);
  }
  const posts = Math.max(2, Math.ceil(len / 2.2) + 1);
  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1);
    const px = THREE.MathUtils.lerp(x1, x2, t);
    const pz = THREE.MathUtils.lerp(z1, z2, t);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6), railMat);
    post.position.set(px, baseY + 0.55, pz);
    group.add(post);
  }
}

function addWallBoxWithCollider(
  group: THREE.Group,
  worldOrigin: THREE.Vector3,
  colliders: ColliderBox[],
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  castShadow = true
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(cx, cy, cz);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  group.add(mesh);

  colliders.push({
    minX: worldOrigin.x + cx - w * 0.5,
    maxX: worldOrigin.x + cx + w * 0.5,
    minZ: worldOrigin.z + cz - d * 0.5,
    maxZ: worldOrigin.z + cz + d * 0.5,
    minY: worldOrigin.y + cy - h * 0.5,
    maxY: worldOrigin.y + cy + h * 0.5,
  });
}

function addFloorWithWalkable(
  group: THREE.Group,
  worldOrigin: THREE.Vector3,
  floors: WalkableFloor[],
  cx: number,
  topY: number,
  cz: number,
  w: number,
  thickness: number,
  d: number,
  mat: THREE.Material
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), mat);
  mesh.position.set(cx, topY - thickness * 0.5, cz);
  mesh.receiveShadow = true;
  group.add(mesh);

  floors.push({
    minX: worldOrigin.x + cx - w * 0.5,
    maxX: worldOrigin.x + cx + w * 0.5,
    minZ: worldOrigin.z + cz - d * 0.5,
    maxZ: worldOrigin.z + cz + d * 0.5,
    yStart: worldOrigin.y + topY,
    yEnd: worldOrigin.y + topY,
  });
}

function addStairRamp(
  group: THREE.Group,
  worldOrigin: THREE.Vector3,
  floors: WalkableFloor[],
  cx: number,
  cz: number,
  w: number,
  d: number,
  yStart: number,
  yEnd: number,
  axis: 'x' | 'z',
  mat: THREE.Material,
  railMat: THREE.Material
) {
  const steps = Math.max(6, Math.round(Math.abs(yEnd - yStart) * 5));
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) / steps;
    const sy = THREE.MathUtils.lerp(yStart, yEnd, t);
    const sx = axis === 'x' ? cx - d * 0.5 + t * d : cx;
    const sz = axis === 'z' ? cz - d * 0.5 + t * d : cz;
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(axis === 'x' ? d / steps + 0.04 : w, 0.22, axis === 'z' ? d / steps + 0.04 : w),
      mat
    );
    step.position.set(sx, sy - 0.11, sz);
    step.receiveShadow = true;
    group.add(step);
  }

  // Handrails on stair edges
  if (axis === 'z') {
    for (const xSide of [-w * 0.48, w * 0.48]) {
      const startP = new THREE.Vector3(cx + xSide, yStart + 0.95, cz - d * 0.5);
      const endP = new THREE.Vector3(cx + xSide, yEnd + 0.95, cz + d * 0.5);
      const curve = new THREE.LineCurve3(startP, endP);
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 2, 0.035, 6, false), railMat);
      group.add(rail);
    }
  } else {
    for (const zSide of [-w * 0.48, w * 0.48]) {
      const startP = new THREE.Vector3(cx - d * 0.5, yStart + 0.95, cz + zSide);
      const endP = new THREE.Vector3(cx + d * 0.5, yEnd + 0.95, cz + zSide);
      const curve = new THREE.LineCurve3(startP, endP);
      const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 2, 0.035, 6, false), railMat);
      group.add(rail);
    }
  }

  floors.push({
    minX: worldOrigin.x + cx - (axis === 'x' ? d : w) * 0.5,
    maxX: worldOrigin.x + cx + (axis === 'x' ? d : w) * 0.5,
    minZ: worldOrigin.z + cz - (axis === 'z' ? d : w) * 0.5,
    maxZ: worldOrigin.z + cz + (axis === 'z' ? d : w) * 0.5,
    yStart: worldOrigin.y + yStart,
    yEnd: worldOrigin.y + yEnd,
    rampAxis: axis,
  });
}

/**
 * Builds an enterable, interior-walkable, architectural & engineering-accurate 3D Reactor Building
 * with an exterior airlock door, interior catwalk, overhead crane, and distinct hero reactor core!
 */
export function buildReactorBuilding(
  typeId: ReactorTypeId,
  padIndex: number,
  worldOrigin: THREE.Vector3,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
  floors: WalkableFloor[],
  doors: DoorHandle[],
  doorInteractables: THREE.Object3D[]
): ReactorVisualHandle {
  const group = new THREE.Group();
  group.position.copy(worldOrigin);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.concreteMap,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({
    color: 0x565d67,
    map: textures.concreteMap,
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.steelMap,
    roughnessMap: textures.steelRoughness,
    roughness: 0.32,
    metalness: 0.84,
    flatShading: true,
  });
  const grateMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorGrateMap,
    roughness: 0.55,
    metalness: 0.72,
    flatShading: true,
  });
  const claddingMat = new THREE.MeshStandardMaterial({
    color: 0xaab6c4,
    map: textures.claddingMap,
    roughness: 0.52,
    metalness: 0.52,
    flatShading: true,
  });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.35, flatShading: true });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.32, metalness: 0.86, flatShading: true });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.hazardMap, roughness: 0.6, flatShading: true });
  const cherenkovMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 1.6,
    roughness: 0.15,
    metalness: 0.1,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const stackMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.towerRedWhiteMap, roughness: 0.65, flatShading: true });

  // 1. Walkable Interior Floor Slab (13m x 13m, top y = 0.25)
  addFloorWithWalkable(group, worldOrigin, floors, 0, 0.25, 0, 13.4, 0.28, 13.4, grateMat);
  addContactShadow(group, textures.contactShadowMap, 19, 19);

  // Exterior Concrete Walls around 13x13 hall with a South Airlock Doorway (z = +6.5, x in -1.1..+1.1)
  const wallH = 10.5;
  addWallBoxWithCollider(group, worldOrigin, colliders, 0, wallH / 2, -6.5, 13.4, wallH, 0.5, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, -6.5, wallH / 2, 0, 0.5, wallH, 13.4, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 6.5, wallH / 2, 0, 0.5, wallH, 13.4, concreteMat);
  // South wall split left/right around 2.4m wide airlock doorway + upper lintel
  addWallBoxWithCollider(group, worldOrigin, colliders, -3.95, wallH / 2, 6.5, 5.5, wallH, 0.5, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 3.95, wallH / 2, 6.5, 5.5, wallH, 0.5, concreteMat);
  const southLintel = new THREE.Mesh(new THREE.BoxGeometry(2.6, wallH - 2.9, 0.5), concreteMat);
  southLintel.position.set(0, 2.9 + (wallH - 2.9) / 2, 6.5);
  group.add(southLintel);

  // Reactor Block Exterior Identification Sign
  const spec = REACTOR_SPECS[typeId];
  const signTex = createSignTexture(`BLOCK ${padIndex + 1} · ${spec.shortLabel}`, spec.name.slice(0, 32), '#f59e0b');
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 0.95),
    new THREE.MeshBasicMaterial({ map: signTex })
  );
  signMesh.position.set(0, 4.1, 6.78);
  group.add(signMesh);

  // Interior Safety Strip & South Airlock Door
  const airlockDoor = buildInteractiveDoor(
    {
      id: `door_reactor_${padIndex}`,
      label: `Schleusentor Block ${padIndex + 1} (${spec.shortLabel})`,
      kind: 'hinged',
      autoOpenNear: false,
      worldPos: worldOrigin.clone().add(new THREE.Vector3(0, 0.25, 6.5)),
      rotationY: 0,
      width: 2.2,
      height: 2.7,
      accentColor: 0x991b1b,
    },
    steelMat,
    darkConcreteMat
  );
  // Detach from local origin to place relative to scene/group cleanly
  airlockDoor.group.position.set(0, 0.25, 6.5);
  group.add(airlockDoor.group);
  doors.push(airlockDoor.handle);
  colliders.push(airlockDoor.closedCollider);
  doorInteractables.push(...airlockDoor.handle.interactables);

  // Interior Observation Catwalk Balcony (South & West gallery at y = 3.2m + stair along East inner wall)
  addFloorWithWalkable(group, worldOrigin, floors, 0, 3.2, 4.8, 12.2, 0.2, 2.4, grateMat);
  addYellowRailing(group, -5.8, 3.65, 5.8, 3.65, 3.2, railMat);
  addStairRamp(group, worldOrigin, floors, 4.9, 0.6, 1.5, 6.0, 0.25, 3.2, 'z', grateMat, railMat);

  // Interior Overhead Bridge Crane (visible inside every reactor hall)
  const craneBridge = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.65, 1.1), railMat);
  craneBridge.position.set(0, 9.2, -1.2);
  group.add(craneBridge);
  const trolley = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 1.4), steelMat);
  trolley.position.set(0, 8.6, -1.2);
  group.add(trolley);

  // Interior warm-white high-bay luminaire glow bar
  const bayLightBar = new THREE.Mesh(
    new THREE.BoxGeometry(7.0, 0.14, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 1.5 })
  );
  bayLightBar.position.set(0, 10.1, 2.5);
  group.add(bayLightBar);

  // Core Reactor Pit / Pedestal inside the hall (at local (0, 0.25, -1.4))
  const coreHost = new THREE.Group();
  coreHost.position.set(0, 0.25, -1.4);
  group.add(coreHost);

  const coreGroup = new THREE.Group();
  const coreCadGroup = new THREE.Group();
  coreCadGroup.visible = false;
  coreHost.add(coreGroup, coreCadGroup);

  // Subtle low-poly Cherenkov glow ring visible under both procedural & STL reactor cores
  const baseGlowRing = new THREE.Mesh(new THREE.RingGeometry(2.3, 3.0, 12), cherenkovMat);
  baseGlowRing.rotation.x = -Math.PI / 2;
  baseGlowRing.position.y = 0.08;
  coreHost.add(baseGlowRing);

  // Prevent player walking directly into the reactor core pit
  colliders.push({
    minX: worldOrigin.x - 3.6,
    maxX: worldOrigin.x + 3.6,
    minZ: worldOrigin.z - 5.2,
    maxZ: worldOrigin.z + 2.2,
    minY: 0,
    maxY: 12,
  });

  // Roof / Exterior Architectural Silhouette Group (hidden when reactor melts!)
  const intactRoofGroup = new THREE.Group();
  group.add(intactRoofGroup);

  let beaconY = 16.5;

  if (typeId === 'PWR') {
    // EXTERIOR: Iconic cylindrical ribbed containment sleeve + hemispherical dome
    const outerDrum = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.0, 6.2, 24, 1, true), concreteMat);
    outerDrum.position.y = 7.4;
    intactRoofGroup.add(outerDrum);

    const domePts: THREE.Vector2[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * (Math.PI / 2);
      domePts.push(new THREE.Vector2(Math.cos(a) * 6.8, Math.sin(a) * 4.4));
    }
    const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 28), concreteMat);
    dome.position.y = 10.5;
    dome.castShadow = true;
    intactRoofGroup.add(dome);

    // INTERIOR HERO: Pressurized Water Reactor Vessel (RPV) + Bolted Closure Flange + CRDM Standpipes + 2 Vertical Steam Generators
    const pitRing = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.7, 1.3, 24), darkConcreteMat);
    pitRing.position.y = 0.65;
    coreGroup.add(pitRing);

    // Cherenkov glow water ring around upper reactor cavity
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.12, 24), cherenkovMat);
    pool.position.y = 1.32;
    coreGroup.add(pool);

    // Forged Steel Pressure Vessel
    const rpv = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 4.4, 24), steelMat);
    rpv.position.y = 2.6;
    rpv.castShadow = true;
    coreGroup.add(rpv);

    const rpvFlange = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 1.78, 0.35, 24), steelMat);
    rpvFlange.position.y = 4.5;
    coreGroup.add(rpvFlange);

    const rpvHead = new THREE.Mesh(new THREE.SphereGeometry(1.48, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), steelMat);
    rpvHead.position.y = 4.65;
    coreGroup.add(rpvHead);

    // 12 Control Rod Drive Mechanism (CRDM) housings on top of RPV head
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const rad = i % 2 === 0 ? 0.55 : 0.95;
      const crdm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 8), copperMat);
      crdm.position.set(Math.cos(ang) * rad, 5.7, Math.sin(ang) * rad);
      coreGroup.add(crdm);
    }

    // Twin Vertical U-Tube Steam Generators flanking RPV with hot/cold primary coolant loops
    for (const sx of [-2.85, 2.85]) {
      const sg = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.85, 5.4, 20), claddingMat);
      sg.position.set(sx, 2.9, 0);
      sg.castShadow = true;
      coreGroup.add(sg);

      const sgDome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), steelMat);
      sgDome.position.set(sx, 5.6, 0);
      coreGroup.add(sgDome);

      const hotLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.2, 12), steelMat);
      hotLeg.rotation.z = Math.PI / 2;
      hotLeg.position.set(sx * 0.52, 2.8, 0);
      coreGroup.add(hotLeg);
    }
    beaconY = 15.2;
  } else if (typeId === 'BWR') {
    // EXTERIOR: Upper Refueling Bay Clerestory + Drywell Cupola + Off-gas Stack
    const upperHall = new THREE.Mesh(new THREE.BoxGeometry(13.6, 4.4, 13.6), claddingMat);
    upperHall.position.y = 12.6;
    upperHall.castShadow = true;
    intactRoofGroup.add(upperHall);

    const cupola = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 3.2, 24), concreteMat);
    cupola.position.set(0, 16.2, 0);
    intactRoofGroup.add(cupola);

    const offGas = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.0, 20, 16), stackMat);
    offGas.position.set(-5.6, 10.2, -5.6);
    intactRoofGroup.add(offGas);

    // INTERIOR HERO: Torus Suppression Pool + Tall BWR Direct-Cycle Vessel + Vivid Cherenkov Refueling Pool
    const torus = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.68, 12, 24), claddingMat);
    torus.rotation.x = Math.PI / 2;
    torus.position.y = 0.72;
    coreGroup.add(torus);

    const rpv = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 5.6, 24), steelMat);
    rpv.position.y = 3.1;
    coreGroup.add(rpv);

    // Glowing Cherenkov Refueling Cavity Collar
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.25, 24), cherenkovMat);
    pool.position.y = 5.4;
    coreGroup.add(pool);

    // Direct Steam Header Lines & Fuel Transfer Bridge
    for (const sx of [-1.8, 1.8]) {
      const steamPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 3.6, 12), steelMat);
      steamPipe.rotation.z = Math.PI / 2;
      steamPipe.position.set(sx, 4.8, 0);
      coreGroup.add(steamPipe);
    }
    beaconY = 20.5;
  } else if (typeId === 'PHWR') {
    // EXTERIOR: Vaulted arched roof + D2O upgrading tower + heavy water spheres
    const archRoof = new THREE.Mesh(new THREE.CylinderGeometry(6.7, 6.7, 13.4, 16, 1, false, 0, Math.PI), claddingMat);
    archRoof.rotation.z = Math.PI / 2;
    archRoof.position.y = 10.5;
    intactRoofGroup.add(archRoof);

    const d2oTower = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 16, 16), steelMat);
    d2oTower.position.set(-5.8, 8.0, -5.8);
    intactRoofGroup.add(d2oTower);

    // INTERIOR HERO: Horizontal Calandria Vessel + Honeycomb Pressure-Tube End-Fittings + Twin Rail Fueling Machines
    const saddleL = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 3.8), darkConcreteMat);
    saddleL.position.set(-1.8, 1.0, 0);
    const saddleR = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 3.8), darkConcreteMat);
    saddleR.position.set(1.8, 1.0, 0);
    coreGroup.add(saddleL, saddleR);

    const calandria = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 4.2, 24), steelMat);
    calandria.rotation.z = Math.PI / 2;
    calandria.position.y = 3.2;
    coreGroup.add(calandria);

    // Distinctive CANDU horizontal pressure-tube end-fitting grid on both faces
    for (const xFace of [-2.25, 2.25]) {
      for (let ry = -1.2; ry <= 1.2; ry += 0.48) {
        for (let rz = -1.2; rz <= 1.2; rz += 0.48) {
          if (ry * ry + rz * rz <= 1.75) {
            const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 8), copperMat);
            tube.rotation.z = Math.PI / 2;
            tube.position.set(xFace, 3.2 + ry, rz);
            coreGroup.add(tube);
          }
        }
      }
      // Automated rail-mounted Fueling Machine Head
      const fm = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 12), railMat);
      fm.rotation.z = Math.PI / 2;
      fm.position.set(xFace + (xFace < 0 ? -0.9 : 0.9), 3.2, 0);
      coreGroup.add(fm);
    }

    const d2oGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 4.3, 16), cherenkovMat);
    d2oGlow.rotation.z = Math.PI / 2;
    d2oGlow.position.y = 3.2;
    coreGroup.add(d2oGlow);
    beaconY = 17.5;
  } else if (typeId === 'RBMK') {
    // EXTERIOR: Brutalist high-bay crane roof + iconic tall twin-flue red/white stack
    const centralRoof = new THREE.Mesh(new THREE.BoxGeometry(13.4, 3.8, 13.4), claddingMat);
    centralRoof.position.y = 12.2;
    intactRoofGroup.add(centralRoof);

    const ventStack = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.45, 23, 18), stackMat);
    ventStack.position.set(5.4, 11.5, -5.4);
    intactRoofGroup.add(ventStack);

    // INTERIOR HERO: Iconic "Elena" Biological Shield Floor Cap + Instanced Fuel Channel Cap Matrix + Towering RZM Refueling Crane
    const shieldBase = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.5, 1.1, 28), darkConcreteMat);
    shieldBase.position.y = 0.55;
    coreGroup.add(shieldBase);

    const channelCaps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), steelMat, 81);
    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        dummy.position.set(gx * 0.52, 1.18, gz * 0.52);
        dummy.updateMatrix();
        channelCaps.setMatrixAt(idx++, dummy.matrix);
      }
    }
    channelCaps.computeBoundingSphere();
    coreGroup.add(channelCaps);

    // Glowing coolant channels rim
    const glowRim = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 28), cherenkovMat);
    glowRim.rotation.x = -Math.PI / 2;
    glowRim.position.y = 1.12;
    coreGroup.add(glowRim);

    // Tall RBMK Rail-Mounted Refueling Machine (RZM) towering above Elena cap
    const rzmTower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 6.4, 16), railMat);
    rzmTower.position.set(0.6, 4.4, 0);
    coreGroup.add(rzmTower);

    // Flanking Steam Drum Separator Bunkers
    for (const sx of [-3.9, 3.9]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 5.2, 14), claddingMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.set(sx, 3.6, 0);
      coreGroup.add(drum);
    }
    beaconY = 23.4;
  } else if (typeId === 'VVER') {
    // EXTERIOR: 12-ribbed dome + 4 external ECCS accumulator tanks
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6.8, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.44), darkConcreteMat);
    dome.scale.y = 0.55;
    dome.position.y = 10.5;
    intactRoofGroup.add(dome);

    for (let i = 0; i < 4; i++) {
      const eccs = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 6.0, 14), steelMat);
      eccs.position.set(-3.0 + i * 2.0, 3.2, -7.2);
      intactRoofGroup.add(eccs);
    }

    // INTERIOR HERO: Elongated VVER Reactor Vessel + Signature 4 Horizontal Cylindrical Steam Generators
    const rpv = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 5.2, 6), steelMat); // VVER hexagonal core shroud aesthetic
    rpv.position.y = 2.7;
    coreGroup.add(rpv);

    const upperBlock = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.85, 16), railMat);
    upperBlock.position.y = 5.4;
    coreGroup.add(upperBlock);

    const glow = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.14, 18), cherenkovMat);
    glow.position.y = 1.1;
    coreGroup.add(glow);

    // 4 Radial Horizontal Steam Generators (classic VVER hallmark!)
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const hsg = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.6, 16), claddingMat);
      hsg.rotation.z = Math.PI / 2;
      hsg.rotation.y = -ang;
      hsg.position.set(Math.cos(ang) * 2.75, 2.4, Math.sin(ang) * 2.75);
      coreGroup.add(hsg);
    }
    beaconY = 14.8;
  } else {
    // AGR: Octagonal Prestressed Concrete Pressure Vessel (PCPV) + Helical Tendon Bands + 6 Radial CO2 Circulators
    const topHall = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.0, 4.0, 8), claddingMat);
    topHall.position.y = 12.4;
    intactRoofGroup.add(topHall);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 2.6, 14), steelMat);
      pod.rotation.z = Math.PI / 2;
      pod.rotation.y = -a;
      pod.position.set(Math.cos(a) * 6.8, 3.0, Math.sin(a) * 6.8);
      intactRoofGroup.add(pod);
    }

    // INTERIOR HERO: Octagonal PCPV Core Block + Pile-Cap Standpipes + Tall CO2 Charge Machine
    const pcpv = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.7, 4.8, 8), concreteMat);
    pcpv.position.y = 2.4;
    coreGroup.add(pcpv);

    for (const ty of [1.2, 2.4, 3.6]) {
      const tendon = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.09, 6, 16), steelMat);
      tendon.rotation.x = Math.PI / 2;
      tendon.position.y = ty;
      coreGroup.add(tendon);
    }

    const chargeMachine = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 3.6, 16), copperMat);
    chargeMachine.position.set(0, 6.2, 0);
    coreGroup.add(chargeMachine);

    const co2Glow = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.14, 16), cherenkovMat);
    co2Glow.position.y = 4.85;
    coreGroup.add(co2Glow);
    beaconY = 15.2;
  }

  // Aviation warning beacon
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 1.8,
    roughness: 0.3,
  });
  const beaconLight = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), beaconMat);
  beaconLight.position.set(0, beaconY, 0);
  intactRoofGroup.add(beaconLight);

  // MELTDOWN DESTROYED STATE GROUP (Crater rim, exposed rebar, molten core slag, charred debris)
  const damageGroup = new THREE.Group();
  damageGroup.visible = false;
  const scorchMat = new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 0.96, metalness: 0.08 });
  const magmaMat = new THREE.MeshStandardMaterial({
    color: 0xff5500,
    emissive: 0xff3300,
    emissiveIntensity: 3.4,
    roughness: 0.35,
  });

  const breachRim = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.9, 8, 14), scorchMat);
  breachRim.rotation.x = Math.PI / 2;
  breachRim.position.y = 10.4;
  damageGroup.add(breachRim);

  // Twisted exposed steel rebar jutting out of blasted roof crater
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.2, 6), steelMat);
    bar.position.set(Math.cos(a) * 4.4, 11.4, Math.sin(a) * 4.4);
    bar.rotation.z = Math.cos(a) * 0.65;
    bar.rotation.x = -Math.sin(a) * 0.65;
    damageGroup.add(bar);
  }

  const slag = new THREE.Mesh(new THREE.SphereGeometry(2.9, 14, 10), magmaMat);
  slag.scale.y = 0.35;
  slag.position.set(0, 1.4, -1.4);
  damageGroup.add(slag);

  const hazardBar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 0.3), hazardMat);
  hazardBar.position.set(0, 1.4, 5.2);
  damageGroup.add(hazardBar);
  group.add(damageGroup);

  // Expanding Blast Shockwave Ring (animated on meltdown!)
  const shockwaveRing = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 2.8, 32),
    new THREE.MeshBasicMaterial({
      color: 0xff9d42,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  shockwaveRing.rotation.x = -Math.PI / 2;
  shockwaveRing.position.set(0, 4.5, 0);
  shockwaveRing.visible = false;
  group.add(shockwaveRing);

  return {
    group,
    coreProceduralGroup: coreGroup,
    coreCadGroup,
    beaconLight,
    intactRoofGroup,
    damageGroup,
    cherenkovMat,
    shockwaveRing,
  };
}

export function buildCoolingTower(textures: ProceduralTextureSet): {
  group: THREE.Group;
  proceduralGroup: THREE.Group;
  cadSlotGroup: THREE.Group;
  waterMat: THREE.MeshStandardMaterial;
  steamAnchor: THREE.Vector3;
} {
  const group = new THREE.Group();
  const proceduralGroup = new THREE.Group();
  const cadSlotGroup = new THREE.Group();
  cadSlotGroup.visible = false;
  group.add(proceduralGroup, cadSlotGroup);

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.concreteMap,
    roughness: 0.88,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x5c636d, roughness: 0.85, flatShading: true });

  const basinWall = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.5, 1.3, 32, 1, true), concreteMat);
  basinWall.position.y = 0.65;
  basinWall.castShadow = true;
  proceduralGroup.add(basinWall);

  const waterMat = new THREE.MeshStandardMaterial({ color: 0x164e63, roughness: 0.14, metalness: 0.35 });
  const waterDisc = new THREE.Mesh(new THREE.CircleGeometry(8.0, 28), waterMat);
  waterDisc.rotation.x = -Math.PI / 2;
  waterDisc.position.y = 0.9;
  proceduralGroup.add(waterDisc);

  const strutGeo = new THREE.CylinderGeometry(0.18, 0.22, 3.6, 6);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const s1 = new THREE.Mesh(strutGeo, strutMat);
    s1.position.set(Math.cos(a) * 7.2, 2.0, Math.sin(a) * 7.2);
    s1.rotation.z = Math.cos(a) * 0.25;
    s1.rotation.x = -Math.sin(a) * 0.25;
    s1.rotation.y = a;
    proceduralGroup.add(s1);
  }

  const shellPts: THREE.Vector2[] = [];
  const height = 24;
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const y = 3.2 + t * height;
    const r = 4.4 + Math.pow((t - 0.72) * 2.2, 2) * 1.3 + (1 - t) * 1.0;
    shellPts.push(new THREE.Vector2(r, y));
  }
  const shell = new THREE.Mesh(new THREE.LatheGeometry(shellPts, 36), concreteMat);
  shell.castShadow = true;
  proceduralGroup.add(shell);

  const topR = shellPts[shellPts.length - 1].x;
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(topR, 0.26, 8, 36), strutMat);
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = 3.2 + height;
  proceduralGroup.add(topRing);

  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xff2222, emissive: 0xff1111, emissiveIntensity: 1.6 });
  for (const angle of [0, Math.PI]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 8), beaconMat);
    b.position.set(Math.cos(angle) * topR, 3.5 + height, Math.sin(angle) * topR);
    proceduralGroup.add(b);
  }

  addContactShadow(group, textures.contactShadowMap, 20, 20);
  return { group, proceduralGroup, cadSlotGroup, waterMat, steamAnchor: new THREE.Vector3(0, 3.2 + height, 0) };
}

/**
 * Walkable Turbine Hall connected to Control Room Skybridge (South), Reactor Spine (North),
 * Pump House Walkway (West), and Research Institute Walkway (East).
 */
export function buildTurbineHallAndMachinery(
  worldOrigin: THREE.Vector3,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
  floors: WalkableFloor[],
  doors: DoorHandle[],
  doorInteractables: THREE.Object3D[]
): {
  group: THREE.Group;
  turbineRotors: THREE.Object3D[];
  turbineModules: THREE.Group[];
  turbineProceduralGroups: THREE.Group[];
  turbineCadSlots: THREE.Group[];
  generatorModules: THREE.Group[];
  generatorProceduralGroups: THREE.Group[];
  generatorCadSlots: THREE.Group[];
  transformerModules: THREE.Group[];
  transformerProceduralGroups: THREE.Group[];
  transformerCadSlots: THREE.Group[];
} {
  const group = new THREE.Group();
  group.position.copy(worldOrigin);

  const turbineRotors: THREE.Object3D[] = [];
  const turbineModules: THREE.Group[] = [];
  const turbineProceduralGroups: THREE.Group[] = [];
  const turbineCadSlots: THREE.Group[] = [];
  const generatorModules: THREE.Group[] = [];
  const generatorProceduralGroups: THREE.Group[] = [];
  const generatorCadSlots: THREE.Group[] = [];
  const transformerModules: THREE.Group[] = [];
  const transformerProceduralGroups: THREE.Group[] = [];
  const transformerCadSlots: THREE.Group[] = [];

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.steelMap,
    roughnessMap: textures.steelRoughness,
    roughness: 0.32,
    metalness: 0.84,
    flatShading: true,
  });
  const claddingMat = new THREE.MeshStandardMaterial({
    color: 0x5c6b7c,
    map: textures.claddingMap,
    roughness: 0.52,
    metalness: 0.48,
    flatShading: true,
  });
  const darkConcreteMat = new THREE.MeshStandardMaterial({ color: 0x454e59, map: textures.concreteMap, roughness: 0.88, flatShading: true });
  const grateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.floorGrateMap, roughness: 0.55, metalness: 0.72, flatShading: true });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    flatShading: true,
  });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.32, metalness: 0.86, flatShading: true });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.35, flatShading: true });

  // Main Walkable Floor (30m x 13m, top y = 0.25)
  addFloorWithWalkable(group, worldOrigin, floors, 0, 0.25, 0, 30, 0.28, 13, darkConcreteMat);

  // Elevated Steel Inspection Gallery along South edge (y = 2.0, zLocal in 3.8..6.3) + Stairs to main floor
  addFloorWithWalkable(group, worldOrigin, floors, 0, 2.0, 5.0, 28, 0.2, 2.6, grateMat);
  addYellowRailing(group, -13.2, 3.75, 8.2, 3.75, 2.0, railMat);
  addStairRamp(group, worldOrigin, floors, 10.6, 1.8, 1.8, 4.0, 0.25, 2.0, 'z', grateMat, railMat);

  // Portal Frames & Roof
  for (let x = -12; x <= 12; x += 6) {
    for (const zSign of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9.0, 0.5), steelMat);
      col.position.set(x, 4.75, zSign * 6.3);
      group.add(col);
    }
    const truss = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 13.0), steelMat);
    truss.position.set(x, 9.2, 0);
    group.add(truss);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(30.4, 0.45, 13.4), claddingMat);
  roof.position.y = 9.5;
  roof.castShadow = true;
  group.add(roof);

  // Perimeter Walls with 4 Real Openable Doors (North, South Skybridge, West to Pump House, East to Research)
  const wH = 9.0;
  // North Wall (split around x=0 doorway)
  addWallBoxWithCollider(group, worldOrigin, colliders, -8.3, wH / 2, -6.5, 13.4, wH, 0.45, claddingMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 8.3, wH / 2, -6.5, 13.4, wH, 0.45, claddingMat);
  // South Wall (split around x=0 elevated skybridge doorway + clerestory window)
  addWallBoxWithCollider(group, worldOrigin, colliders, -8.3, wH / 2, 6.5, 13.4, wH, 0.45, claddingMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 8.3, wH / 2, 6.5, 13.4, wH, 0.45, claddingMat);
  // West Wall (split around z=0 doorway)
  addWallBoxWithCollider(group, worldOrigin, colliders, -15.0, wH / 2, -3.9, 0.45, wH, 5.2, claddingMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, -15.0, wH / 2, 3.9, 0.45, wH, 5.2, claddingMat);
  // East Wall (split around z=0 doorway)
  addWallBoxWithCollider(group, worldOrigin, colliders, 15.0, wH / 2, -3.9, 0.45, wH, 5.2, claddingMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 15.0, wH / 2, 3.9, 0.45, wH, 5.2, claddingMat);

  // Overhead Yellow Gantry Crane
  const crane = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 12.0), railMat);
  crane.position.set(-2, 7.8, 0);
  group.add(crane);

  // Exterior Sign
  const tSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 1.15),
    new THREE.MeshBasicMaterial({ map: createSignTexture('TURBINENHALLE', 'DAMPFTURBINEN & GENERATOREN', '#38bdf8') })
  );
  tSign.position.set(0, 6.2, -6.78);
  tSign.rotation.y = Math.PI;
  group.add(tSign);

  // 4 Functional Doors
  const thDoors: { spec: Parameters<typeof buildInteractiveDoor>[0]; localPos: [number, number, number] }[] = [
    {
      spec: {
        id: 'door_turbine_north',
        label: 'Nordtor (zu den Reaktoren)',
        kind: 'sliding',
        worldPos: worldOrigin.clone().add(new THREE.Vector3(0, 0.25, -6.5)),
        rotationY: 0,
        width: 2.8,
        height: 3.0,
      },
      localPos: [0, 0.25, -6.5],
    },
    {
      spec: {
        id: 'door_turbine_south',
        label: 'Verbindungsgang Kontrollzentrum',
        kind: 'sliding',
        worldPos: worldOrigin.clone().add(new THREE.Vector3(0, 2.0, 6.5)),
        rotationY: 0,
        width: 2.8,
        height: 2.8,
      },
      localPos: [0, 2.0, 6.5],
    },
    {
      spec: {
        id: 'door_turbine_west',
        label: 'Westtor (zum Pumpenhaus)',
        kind: 'hinged',
        worldPos: worldOrigin.clone().add(new THREE.Vector3(-15.0, 0.25, 0)),
        rotationY: Math.PI / 2,
        width: 2.4,
        height: 2.8,
      },
      localPos: [-15.0, 0.25, 0],
    },
    {
      spec: {
        id: 'door_turbine_east',
        label: 'Osttor (zur Forschungsinstitution)',
        kind: 'hinged',
        worldPos: worldOrigin.clone().add(new THREE.Vector3(15.0, 0.25, 0)),
        rotationY: Math.PI / 2,
        width: 2.4,
        height: 2.8,
      },
      localPos: [15.0, 0.25, 0],
    },
  ];
  thDoors.forEach((d) => {
    const built = buildInteractiveDoor(d.spec, steelMat, darkConcreteMat);
    built.group.position.set(...d.localPos);
    group.add(built.group);
    doors.push(built.handle);
    colliders.push(built.closedCollider);
    doorInteractables.push(...built.handle.interactables);
  });

  // Covered Glazed Connecting Skybridge Corridor linking Control Room (z=17) -> Turbine Hall Gallery (z=10.5)
  addFloorWithWalkable(group, worldOrigin, floors, 0, 2.0, 9.75, 4.2, 0.22, 6.6, grateMat);
  const corrRoof = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 6.6), claddingMat);
  corrRoof.position.set(0, 5.2, 9.75);
  group.add(corrRoof);
  for (const cx of [-2.05, 2.05]) {
    const cGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.9, 6.4), glassMat);
    cGlass.position.set(cx, 3.6, 9.75);
    group.add(cGlass);
    colliders.push({
      minX: worldOrigin.x + cx - 0.15,
      maxX: worldOrigin.x + cx + 0.15,
      minZ: worldOrigin.z + 6.5,
      maxZ: worldOrigin.z + 13.0,
      minY: 2.0,
      maxY: 5.5,
    });
  }

  // 3 Parallel Multi-Stage Steam Turbine + Generator + Exterior Step-Up Transformer Trains
  for (let idx = 0; idx < 3; idx++) {
    const zRow = -3.6 + idx * 3.1;
    const turbGroup = new THREE.Group();
    turbGroup.position.set(-4.5, 0.25, zRow);

    const turbProc = new THREE.Group();
    const turbCad = new THREE.Group();
    turbCad.visible = false;
    turbGroup.add(turbProc, turbCad);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.35, 2.1), darkConcreteMat);
    plinth.position.y = 0.68;
    turbProc.add(plinth);

    // Spinning rotor & coupling indicator (stays visible even with low-poly STL turbine casing!)
    const rotorGroup = new THREE.Group();
    rotorGroup.position.set(4.8, 1.55, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 4.2, 8), steelMat);
    shaft.rotation.z = Math.PI / 2;
    rotorGroup.add(shaft);
    const couplerHub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.35, 8), copperMat);
    couplerHub.rotation.z = Math.PI / 2;
    rotorGroup.add(couplerHub);
    turbGroup.add(rotorGroup);

    const procRotorVisual = new THREE.Group();
    procRotorVisual.position.set(0, 2.2, 0);
    const longShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 11.5, 8), steelMat);
    longShaft.rotation.z = Math.PI / 2;
    longShaft.position.x = 1.6;
    procRotorVisual.add(longShaft);
    for (let w = 0; w < 3; w++) {
      const rad = 0.8 + w * 0.24;
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, 0.4, 8), steelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.x = -2.2 + w * 2.0;
      procRotorVisual.add(wheel);
    }
    turbProc.add(procRotorVisual);

    turbineRotors.push(rotorGroup);
    turbineModules.push(turbGroup);
    turbineProceduralGroups.push(turbProc);
    turbineCadSlots.push(turbCad);
    group.add(turbGroup);

    const genGroup = new THREE.Group();
    genGroup.position.set(5.6, 0.25, zRow);
    const genProc = new THREE.Group();
    const genCad = new THREE.Group();
    genCad.visible = false;
    genGroup.add(genProc, genCad);

    const genBody = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.12, 4.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.4, metalness: 0.65, flatShading: true })
    );
    genBody.rotation.z = Math.PI / 2;
    genBody.position.y = 2.05;
    genProc.add(genBody);

    const exciter = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 1.7), copperMat);
    exciter.position.set(3.1, 1.7, 0);
    genProc.add(exciter);

    generatorModules.push(genGroup);
    generatorProceduralGroups.push(genProc);
    generatorCadSlots.push(genCad);
    group.add(genGroup);

    // Exterior Step-Up Transformer outside East wall (grounded on concrete apron y = 0)
    const txGroup = new THREE.Group();
    txGroup.position.set(17.8, 0, zRow);
    const txProc = new THREE.Group();
    const txCad = new THREE.Group();
    txCad.visible = false;
    txGroup.add(txProc, txCad);

    const tx = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 2.2), steelMat);
    tx.position.set(0, 1.3, 0);
    txProc.add(tx);

    transformerModules.push(txGroup);
    transformerProceduralGroups.push(txProc);
    transformerCadSlots.push(txCad);
    group.add(txGroup);
  }

  addContactShadow(group, textures.contactShadowMap, 36, 18);
  return {
    group,
    turbineRotors,
    turbineModules,
    turbineProceduralGroups,
    turbineCadSlots,
    generatorModules,
    generatorProceduralGroups,
    generatorCadSlots,
    transformerModules,
    transformerProceduralGroups,
    transformerCadSlots,
  };
}

/**
 * Walkable Enclosed Industrial Pump House (-28, 0, 4) with 4 animated centrifugal pumps,
 * intake grate trench, electrical MCC switchgear, and interactive 3D valve/pump controls!
 */
export function buildPumpHouse(
  worldOrigin: THREE.Vector3,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
  floors: WalkableFloor[],
  doors: DoorHandle[],
  doorInteractables: THREE.Object3D[]
): {
  group: THREE.Group;
  flywheels: THREE.Object3D[];
  pumpUnits: THREE.Group[];
  pumpProceduralGroups: THREE.Group[];
  pumpCadSlots: THREE.Group[];
  statusLedMats: THREE.MeshStandardMaterial[];
  interactables: THREE.Object3D[];
} {
  const group = new THREE.Group();
  group.position.copy(worldOrigin);

  const flywheels: THREE.Object3D[] = [];
  const pumpUnits: THREE.Group[] = [];
  const pumpProceduralGroups: THREE.Group[] = [];
  const pumpCadSlots: THREE.Group[] = [];
  const statusLedMats: THREE.MeshStandardMaterial[] = [];
  const interactables: THREE.Object3D[] = [];

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.concreteMap, roughness: 0.86, flatShading: true });
  const claddingMat = new THREE.MeshStandardMaterial({ color: 0x475569, map: textures.claddingMap, roughness: 0.5, metalness: 0.55, flatShading: true });
  const grateMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.floorGrateMap, roughness: 0.5, metalness: 0.75, flatShading: true });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.steelMap, roughness: 0.3, metalness: 0.86, flatShading: true });
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.36, metalness: 0.65, flatShading: true });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, flatShading: true });
  const valveRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.55, flatShading: true });

  // Walkable floor (14m x 12m, top y = 0.25)
  addFloorWithWalkable(group, worldOrigin, floors, 0, 0.25, 0, 14, 0.28, 12, grateMat);

  // Walls + East Entrance Door facing Turbine Hall
  const wH = 6.2;
  addWallBoxWithCollider(group, worldOrigin, colliders, 0, wH / 2, -6.0, 14.4, wH, 0.45, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 0, wH / 2, 6.0, 14.4, wH, 0.45, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, -7.0, wH / 2, 0, 0.45, wH, 12.4, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 7.0, wH / 2, -3.6, 0.45, wH, 4.8, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 7.0, wH / 2, 3.6, 0.45, wH, 4.8, concreteMat);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.4, 12.6), claddingMat);
  roof.position.y = wH + 0.15;
  roof.castShadow = true;
  group.add(roof);

  // Illuminated Signage above East Door
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.0),
    new THREE.MeshBasicMaterial({ map: createSignTexture('PUMPENHAUS', 'KÜHLWASSER-VERSORGUNG', '#0284c7') })
  );
  sign.position.set(7.28, 4.2, 0);
  sign.rotation.y = Math.PI / 2;
  group.add(sign);

  // East Security Door
  const pDoor = buildInteractiveDoor(
    {
      id: 'door_pumphouse_east',
      label: 'Sicherheitstür Pumpenhaus',
      kind: 'hinged',
      worldPos: worldOrigin.clone().add(new THREE.Vector3(7.0, 0.25, 0)),
      rotationY: Math.PI / 2,
      width: 2.2,
      height: 2.75,
      accentColor: 0x0369a1,
    },
    steelMat,
    concreteMat
  );
  pDoor.group.position.set(7.0, 0.25, 0);
  group.add(pDoor.group);
  doors.push(pDoor.handle);
  colliders.push(pDoor.closedCollider);
  doorInteractables.push(...pDoor.handle.interactables);

  // Overhead hoist rail & ceiling luminaire
  const hoist = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.35, 0.35), yellowMat);
  hoist.position.set(0, 5.4, -1.6);
  group.add(hoist);

  // 4 Massive Centrifugal Cooling Water Pumps (aligned at zLocal = -1.6)
  for (let i = 0; i < 4; i++) {
    const unit = new THREE.Group();
    const px = -4.5 + i * 3.0;
    unit.position.set(px, 0.25, -1.6);

    const pumpProc = new THREE.Group();
    const pumpCad = new THREE.Group();
    pumpCad.visible = false;
    unit.add(pumpProc, pumpCad);

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 2.4), concreteMat);
    plinth.position.y = 0.22;
    pumpProc.add(plinth);

    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 1.02, 1.6, 8), steelMat);
    casing.position.y = 1.25;
    pumpProc.add(casing);

    const dischargeElbow = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.6, 8), motorMat);
    dischargeElbow.rotation.x = Math.PI / 2;
    dischargeElbow.position.set(0, 1.4, -1.5);
    pumpProc.add(dischargeElbow);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.0, 8), motorMat);
    motor.position.y = 3.0;
    pumpProc.add(motor);

    const flywheel = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.16, 8), steelMat);
    flywheel.position.y = 4.18;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.18), yellowMat);
    flywheel.add(crossBar);
    unit.add(flywheel);

    // Interactive Isolation Valve Handwheel on front of pump
    const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 6, 10), valveRedMat);
    valveWheel.position.set(0, 1.45, 1.22);
    valveWheel.userData.controlAction = 'toggle_pump';
    valveWheel.userData.label = `Pumpe ${i + 1} schalten (Ein/Aus)`;
    unit.add(valveWheel);
    interactables.push(valveWheel);

    // Status LED on pump housing
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.5 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), ledMat);
    led.position.set(0.65, 2.1, 0.92);
    unit.add(led);
    statusLedMats.push(ledMat);

    flywheels.push(flywheel);
    pumpUnits.push(unit);
    pumpProceduralGroups.push(pumpProc);
    pumpCadSlots.push(pumpCad);
    group.add(unit);
  }

  // Local MCC Switchgear Cabinets along South Wall (zLocal = +4.2) with Pump Speed Controls
  for (let c = 0; c < 3; c++) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 0.9), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6, flatShading: true }));
    cab.position.set(-3.2 + c * 3.0, 1.4, 4.4);
    group.add(cab);
  }
  const speedUpBtn = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.15), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.8 }));
  speedUpBtn.position.set(-0.2, 1.65, 3.92);
  speedUpBtn.userData.controlAction = 'pump_speed_up';
  speedUpBtn.userData.label = 'Pumpendrehzahl erhöhen (+15%)';
  group.add(speedUpBtn);
  interactables.push(speedUpBtn);

  const speedDownBtn = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.15), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.8 }));
  speedDownBtn.position.set(-0.8, 1.65, 3.92);
  speedDownBtn.userData.controlAction = 'pump_speed_down';
  speedDownBtn.userData.label = 'Pumpendrehzahl senken (-15%)';
  group.add(speedDownBtn);
  interactables.push(speedDownBtn);

  addContactShadow(group, textures.contactShadowMap, 18, 15);
  return { group, flywheels, pumpUnits, pumpProceduralGroups, pumpCadSlots, statusLedMats, interactables };
}

/**
 * Walkable Modern Nuclear Research Institute (29, 0, 14) with automatic glass doors,
 * Cherenkov lab vitrine, supercomputer racks, and interactive Research Terminal.
 */
export function buildResearchInstitute(
  worldOrigin: THREE.Vector3,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
  floors: WalkableFloor[],
  doors: DoorHandle[],
  doorInteractables: THREE.Object3D[]
): ResearchInstituteHandle {
  const group = new THREE.Group();
  group.position.copy(worldOrigin);

  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, map: textures.concreteMap, roughness: 0.8, flatShading: true });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6, flatShading: true });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.steelMap, roughness: 0.25, metalness: 0.88, flatShading: true });
  const labFloorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, map: textures.floorGrateMap, roughness: 0.35, metalness: 0.3, flatShading: true });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });

  // Walkable cleanroom floor (14m x 12m, top y = 0.25)
  addFloorWithWalkable(group, worldOrigin, floors, 0, 0.25, 0, 14, 0.28, 12, labFloorMat);

  const wH = 5.6;
  addWallBoxWithCollider(group, worldOrigin, colliders, 0, wH / 2, -6.0, 14.4, wH, 0.4, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 0, wH / 2, 6.0, 14.4, wH, 0.4, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 7.0, wH / 2, 0, 0.4, wH, 12.4, concreteMat);
  // West Entrance Wall split around zLocal = 0 doorway
  addWallBoxWithCollider(group, worldOrigin, colliders, -7.0, wH / 2, -3.7, 0.4, wH, 5.0, concreteMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, -7.0, wH / 2, 3.7, 0.4, wH, 5.0, concreteMat);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.4, 12.6), darkMat);
  roof.position.y = wH + 0.15;
  roof.castShadow = true;
  group.add(roof);

  // Exterior Illuminated Sign & Roof Chiller
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.4, 1.15),
    new THREE.MeshBasicMaterial({ map: createSignTexture('FORSCHUNGSINSTITUTION', 'NUKLEARE F&E · TECHNOLOGIEZENTRUM', '#38bdf8') })
  );
  sign.position.set(-7.26, 4.2, 0);
  sign.rotation.y = -Math.PI / 2;
  group.add(sign);

  const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 2.6), steelMat);
  hvac.position.set(1.5, wH + 0.85, 0);
  group.add(hvac);

  // Automatic Sliding Glass Vestibule Door (West entrance)
  const rDoor = buildInteractiveDoor(
    {
      id: 'door_research_west',
      label: 'Eingang Forschungsinstitution',
      kind: 'sliding',
      worldPos: worldOrigin.clone().add(new THREE.Vector3(-7.0, 0.25, 0)),
      rotationY: Math.PI / 2,
      width: 2.6,
      height: 2.8,
      accentColor: 0x0f172a,
    },
    steelMat,
    darkMat
  );
  rDoor.group.position.set(-7.0, 0.25, 0);
  group.add(rDoor.group);
  doors.push(rDoor.handle);
  colliders.push(rDoor.closedCollider);
  doorInteractables.push(...rDoor.handle.interactables);

  // Interactive 3D-CAD & Printables Lab Vitrine (North-East)
  const interactables: THREE.Object3D[] = [];
  const vitrineBase = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.7, 16), steelMat);
  vitrineBase.position.set(3.8, 0.6, -3.2);
  vitrineBase.userData.controlAction = 'open_model_studio';
  vitrineBase.userData.label = '3D-CAD & Printables Studio öffnen';
  group.add(vitrineBase);
  interactables.push(vitrineBase);

  const vitrineGlowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.15, 24),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.4, side: THREE.DoubleSide })
  );
  vitrineGlowRing.rotation.x = -Math.PI / 2;
  vitrineGlowRing.position.set(3.8, 0.96, -3.2);
  group.add(vitrineGlowRing);

  const vitrineAnchor = new THREE.Group();
  vitrineAnchor.position.set(3.8, 0.96, -3.2);
  group.add(vitrineAnchor);

  const vitrineGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 2.7, 16, 1, true), glassMat);
  vitrineGlass.position.set(3.8, 2.32, -3.2);
  group.add(vitrineGlass);

  // Supercomputer Server Racks with Blinking LEDs along North Wall
  const serverLeds: THREE.MeshStandardMaterial[] = [];
  for (let s = 0; s < 4; s++) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.8, 1.0), darkMat);
    rack.position.set(-4.2 + s * 1.45, 1.65, -4.8);
    group.add(rack);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.5 });
    const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 0.05), ledMat);
    ledStrip.position.set(-4.2 + s * 1.45, 2.6, -4.28);
    group.add(ledStrip);
    serverLeds.push(ledMat);
  }

  // Interactive 3D Research Workstation Terminal (center-east facing -X entrance)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.05, 2.8), darkMat);
  desk.position.set(2.4, 0.77, 1.2);
  group.add(desk);

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const screenCtx = c.getContext('2d')!;
  const screenTex = new THREE.CanvasTexture(c);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const terminalMonitor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.25),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  terminalMonitor.position.set(2.2, 2.05, 1.2);
  terminalMonitor.rotation.y = -Math.PI / 2;
  terminalMonitor.userData.controlAction = 'open_research_terminal';
  terminalMonitor.userData.label = 'Forschungsterminal öffnen';
  group.add(terminalMonitor);
  interactables.push(terminalMonitor);

  const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.4, 2.48), steelMat);
  monitorFrame.position.set(2.3, 2.05, 1.2);
  monitorFrame.userData.controlAction = 'open_research_terminal';
  monitorFrame.userData.label = 'Forschungsterminal öffnen';
  group.add(monitorFrame);
  interactables.push(monitorFrame);

  addContactShadow(group, textures.contactShadowMap, 18, 15);
  return { group, screenTex, screenCtx, serverLeds, vitrineAnchor, interactables };
}

/**
 * Modern Walkable Nuclear Control Center (0, 0, 23, floor y = 2.0) with:
 * - South hinged entrance door + concrete entry ramp/stairs
 * - North sliding door directly into the Glazed Skybridge Corridor -> Turbine Hall
 * - 5 live SCADA monitors, 12 analog dials, 6 clickable 3D console controls
 * - Large 3D Electronic Wall Upgrade Touchscreen (East Wall)
 */
export function buildControlRoomBuilding(
  worldOrigin: THREE.Vector3,
  textures: ProceduralTextureSet,
  colliders: ColliderBox[],
  floors: WalkableFloor[],
  doors: DoorHandle[],
  doorInteractables: THREE.Object3D[]
): ControlRoomVisualHandle {
  const group = new THREE.Group();
  group.position.copy(worldOrigin);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x262d38, map: textures.concreteMap, roughness: 0.82, metalness: 0.1, flatShading: true });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, map: textures.floorGrateMap, roughness: 0.45, metalness: 0.35, flatShading: true });
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.45, metalness: 0.7, flatShading: true });
  const steelTrimMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: textures.steelMap, roughness: 0.28, metalness: 0.85, flatShading: true });
  const railMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.35, flatShading: true });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.08,
    metalness: 0.2,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });

  // Main Elevated Control Room Floor (18m x 12m, top y = 2.0)
  addFloorWithWalkable(group, worldOrigin, floors, 0, 2.0, 0, 18.0, 2.0, 12.0, floorMat);

  // Exterior South Entry Stairs (zLocal: 6.0 -> 10.0, y: 2.0 -> 0.0)
  addStairRamp(group, worldOrigin, floors, 0, 8.0, 3.2, 4.0, 2.0, 0.0, 'z', wallMat, railMat);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.45, 12.2), wallMat);
  ceiling.position.y = 7.0;
  ceiling.castShadow = true;
  group.add(ceiling);

  // Side Walls (xLocal = +-9.0)
  addWallBoxWithCollider(group, worldOrigin, colliders, -9.0, 4.5, 0, 0.45, 5.0, 12.2, wallMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 9.0, 4.5, 0, 0.45, 5.0, 12.2, wallMat);

  // South Wall (split around x=0 airlock door)
  addWallBoxWithCollider(group, worldOrigin, colliders, -5.2, 4.5, 6.0, 7.6, 5.0, 0.45, wallMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 5.2, 4.5, 6.0, 7.6, 5.0, 0.45, wallMat);

  // North Wall facing Plant & Skybridge (low parapet + panoramic observation window + center skybridge doorway)
  addWallBoxWithCollider(group, worldOrigin, colliders, -5.2, 2.7, -6.0, 7.6, 1.4, 0.45, wallMat);
  addWallBoxWithCollider(group, worldOrigin, colliders, 5.2, 2.7, -6.0, 7.6, 1.4, 0.45, wallMat);
  for (const xSide of [-5.2, 5.2]) {
    const obsGlass = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.4, 0.1), glassMat);
    obsGlass.position.set(xSide, 5.1, -6.0);
    group.add(obsGlass);
  }

  // Control Center Signs & Rooftop HVAC
  const crSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.0, 1.1),
    new THREE.MeshBasicMaterial({ map: createSignTexture('KONTROLLZENTRUM', 'HAUPTWARTE · REAKTORSTEUERUNG', '#f59e0b') })
  );
  crSign.position.set(0, 5.6, 6.26);
  group.add(crSign);

  for (const hx of [-4.2, 3.6]) {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 2.2), steelTrimMat);
    hvac.position.set(hx, 7.75, 1.0);
    group.add(hvac);
  }

  // South Hinged Security Door & North Automatic Skybridge Door
  const southDoor = buildInteractiveDoor(
    {
      id: 'door_control_south',
      label: 'Haupteingang Kontrollzentrum',
      kind: 'hinged',
      worldPos: worldOrigin.clone().add(new THREE.Vector3(0, 2.0, 6.0)),
      rotationY: 0,
      width: 2.3,
      height: 2.75,
      accentColor: 0x334155,
    },
    steelTrimMat,
    wallMat
  );
  southDoor.group.position.set(0, 2.0, 6.0);
  group.add(southDoor.group);
  doors.push(southDoor.handle);
  colliders.push(southDoor.closedCollider);
  doorInteractables.push(...southDoor.handle.interactables);

  const northDoor = buildInteractiveDoor(
    {
      id: 'door_control_north',
      label: 'Übergang Turbinenhalle',
      kind: 'sliding',
      worldPos: worldOrigin.clone().add(new THREE.Vector3(0, 2.0, -6.0)),
      rotationY: 0,
      width: 2.6,
      height: 2.8,
    },
    steelTrimMat,
    wallMat
  );
  northDoor.group.position.set(0, 2.0, -6.0);
  group.add(northDoor.group);
  doors.push(northDoor.handle);
  colliders.push(northDoor.closedCollider);
  doorInteractables.push(...northDoor.handle.interactables);

  // Interior Acoustic Ceiling LED Strips
  for (const lx of [-3.5, 3.5]) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.08, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0xbae6fd, emissiveIntensity: 1.3 })
    );
    lamp.position.set(lx, 6.72, 0.5);
    group.add(lamp);
  }

  // Main Curved/Wide Operator SCADA Desk (centered at x=0, zLocal=-2.6, y=2.0)
  const deskZ = -2.6;
  const deskBase = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.05, 1.9), deskMat);
  deskBase.position.set(0, 2.52, deskZ);
  group.add(deskBase);
  colliders.push({
    minX: worldOrigin.x - 4.8,
    maxX: worldOrigin.x + 4.8,
    minZ: worldOrigin.z + deskZ - 0.95,
    maxZ: worldOrigin.z + deskZ + 0.95,
    minY: 2.0,
    maxY: 4.5,
  });

  const slopedPanel = new THREE.Mesh(
    new THREE.BoxGeometry(9.4, 0.22, 1.6),
    new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.42, metalness: 0.65 })
  );
  slopedPanel.position.set(0, 3.12, deskZ + 0.05);
  slopedPanel.rotation.x = 0.22;
  group.add(slopedPanel);

  // Monitor Gantry Hood + 5 High-Res SCADA Screens
  const hood = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.25, 0.55), deskMat);
  hood.position.set(0, 3.92, deskZ - 0.72);
  group.add(hood);

  const screenTextures: THREE.CanvasTexture[] = [];
  const screenContexts: CanvasRenderingContext2D[] = [];
  for (let s = 0; s < 5; s++) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    screenTextures.push(tex);
    screenContexts.push(ctx);

    const monitor = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 0.92), new THREE.MeshBasicMaterial({ map: tex }));
    monitor.position.set(-3.65 + s * 1.825, 3.92, deskZ - 0.43);
    group.add(monitor);
  }

  // Interactive 3D Console Controls on Desk (y ~ 3.28)
  const interactables: THREE.Object3D[] = [];

  const makeControlCollar = (x: number, z: number, radius = 0.16) => {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.15, 0.12, 14),
      steelTrimMat
    );
    collar.position.set(x, 3.21, z);
    group.add(collar);
  };

  const dialBase = new THREE.Group();
  dialBase.position.set(-3.0, 3.27, deskZ + 0.18);
  const dialKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.26, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.7 })
  );
  const dialPtr = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.12, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.5 })
  );
  dialPtr.position.set(0, 0.08, -0.07);
  dialKnob.add(dialPtr);
  dialKnob.userData.controlAction = 'cycle_power';
  dialKnob.userData.label = 'Steuerstäbe / Leistung (+10%)';
  dialBase.add(dialKnob);
  group.add(dialBase);
  interactables.push(dialKnob);

  makeControlCollar(-1.6, deskZ + 0.25, 0.13);
  const pumpSwitchPivot = new THREE.Group();
  pumpSwitchPivot.position.set(-1.6, 3.24, deskZ + 0.25);
  const pumpLever = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.32, 8),
    new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.35, metalness: 0.6 })
  );
  pumpLever.position.y = 0.14;
  pumpLever.userData.controlAction = 'toggle_pump';
  pumpLever.userData.label = 'Hauptkühlpumpe umschalten';
  pumpSwitchPivot.add(pumpLever);
  group.add(pumpSwitchPivot);
  interactables.push(pumpLever);

  makeControlCollar(-0.3, deskZ + 0.18, 0.12);
  const valveWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.21, 0.045, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.5 })
  );
  valveWheel.rotation.x = Math.PI / 2 - 0.22;
  valveWheel.position.set(-0.3, 3.31, deskZ + 0.18);
  valveWheel.userData.controlAction = 'cycle_valve';
  valveWheel.userData.label = 'Dampfventil öffnen (+15%)';
  group.add(valveWheel);
  interactables.push(valveWheel);

  makeControlCollar(1.0, deskZ + 0.25, 0.13);
  const turbPivot = new THREE.Group();
  turbPivot.position.set(1.0, 3.24, deskZ + 0.25);
  const turbLever = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.28, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.5 })
  );
  turbLever.position.y = 0.12;
  turbLever.userData.controlAction = 'toggle_turbine';
  turbLever.userData.label = 'Dampfturbine schalten';
  turbPivot.add(turbLever);
  group.add(turbPivot);
  interactables.push(turbLever);

  makeControlCollar(2.1, deskZ + 0.25, 0.13);
  const genPivot = new THREE.Group();
  genPivot.position.set(2.1, 3.24, deskZ + 0.25);
  const genLever = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.28, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.35, metalness: 0.5 })
  );
  genLever.position.y = 0.12;
  genLever.userData.controlAction = 'toggle_generator';
  genLever.userData.label = 'Generator-Netzschalter';
  genPivot.add(genLever);
  group.add(genPivot);
  interactables.push(genLever);

  const scramCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.26, 0.12, 16),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 })
  );
  scramCollar.position.set(3.25, 3.23, deskZ + 0.25);
  group.add(scramCollar);
  const scramBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.14, 0.16, 16),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.7, roughness: 0.3 })
  );
  scramBtn.position.set(3.25, 3.35, deskZ + 0.25);
  scramBtn.userData.controlAction = 'scram';
  scramBtn.userData.label = 'NOT-SCRAM AUSLÖSEN';
  group.add(scramBtn);
  interactables.push(scramBtn);

  // Solid Angled Side Instrument Wing Cabinets housing the 12 Analog Dial Gauges
  for (const side of [-1, 1]) {
    const wingCabinet = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.55, 0.55), deskMat);
    wingCabinet.position.set(side * 5.85, 3.27, deskZ - 0.15);
    wingCabinet.rotation.y = side * -0.45;
    group.add(wingCabinet);
  }

  // 12 Physical Analog Dial Gauges mounted cleanly on the Wing Cabinets
  const dialNeedles = new Map<GaugeId, THREE.Object3D>();
  const dialCovers = new Map<GaugeId, THREE.Object3D>();
  const warningLamps: THREE.Mesh[] = [];

  ALL_GAUGE_IDS.forEach((gId, idx) => {
    const isLeft = idx < 6;
    const side = isLeft ? -1 : 1;
    const localIdx = idx % 6;
    const col = localIdx % 3;
    const row = Math.floor(localIdx / 3);
    const yaw = side * -0.45;
    const localX = (col - 1) * 0.62;
    const localZ = 0.28;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const dialGroup = new THREE.Group();
    dialGroup.position.set(
      side * 5.85 + localX * cosY + localZ * sinY,
      3.55 + row * 0.65,
      deskZ - 0.15 - localX * sinY + localZ * cosY
    );
    dialGroup.rotation.y = yaw;

    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 16), steelTrimMat);
    bezel.rotation.x = Math.PI / 2;
    dialGroup.add(bezel);

    const faceTex = createDialFaceTexture(GAUGE_SPECS[gId].shortLabel.slice(0, 7), GAUGE_SPECS[gId].unit);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), new THREE.MeshBasicMaterial({ map: faceTex }));
    face.position.z = 0.045;
    dialGroup.add(face);

    const needlePivot = new THREE.Group();
    needlePivot.position.z = 0.055;
    const needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.15, 0.01), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    needle.position.y = 0.055;
    needlePivot.add(needle);
    dialGroup.add(needlePivot);
    dialNeedles.set(gId, needlePivot);

    const cover = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.23, 0.09, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.7, metalness: 0.4 })
    );
    cover.rotation.x = Math.PI / 2;
    cover.position.z = 0.03;
    dialGroup.add(cover);
    dialCovers.set(gId, cover);
    group.add(dialGroup);
  });

  // 4 Physical Annunciator Warning Lamps along Desk Hood Top
  for (let w = 0; w < 4; w++) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.18, 0.12),
      new THREE.MeshStandardMaterial({
        color: w < 2 ? 0xf59e0b : 0xef4444,
        emissive: 0x000000,
        emissiveIntensity: 0,
        roughness: 0.25,
      })
    );
    lamp.position.set(-1.35 + w * 0.9, 4.65, deskZ - 0.55);
    group.add(lamp);
    warningLamps.push(lamp);
  }

  // HUGE 3D ELECTRONIC WALL UPGRADE TOUCHSCREEN PANEL (East Wall inside Control Room!)
  const upgradeCanvas = document.createElement('canvas');
  upgradeCanvas.width = 1024;
  upgradeCanvas.height = 512;
  const upgradeScreenCtx = upgradeCanvas.getContext('2d')!;
  const upgradeScreenTex = new THREE.CanvasTexture(upgradeCanvas);
  upgradeScreenTex.colorSpace = THREE.SRGBColorSpace;

  const upgradeHousing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.5, 4.7), steelTrimMat);
  upgradeHousing.position.set(8.55, 4.15, 0.2);
  group.add(upgradeHousing);

  const upgradeScreenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.45, 2.25),
    new THREE.MeshBasicMaterial({ map: upgradeScreenTex })
  );
  upgradeScreenMesh.position.set(8.4, 4.15, 0.2);
  upgradeScreenMesh.rotation.y = -Math.PI / 2;
  upgradeScreenMesh.userData.isUpgradeScreen = true;
  group.add(upgradeScreenMesh);
  interactables.push(upgradeScreenMesh);

  // Overhead Signage Plaque above the 3D Upgrade Board
  const upgSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 0.55),
    new THREE.MeshBasicMaterial({ map: createSignTexture('UPGRADE-TAFEL', 'TOUCHSCREEN · ANLAGEN-AUSBAU', '#f59e0b') })
  );
  upgSign.position.set(8.42, 5.72, 0.2);
  upgSign.rotation.y = -Math.PI / 2;
  group.add(upgSign);

  // West Wall Relay / Telemetry Cabinet & CAD Diorama Pedestal
  for (let r = 0; r < 3; r++) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.6, 1.8), deskMat);
    cab.position.set(-8.2, 3.3, -2.0 + r * 2.1);
    group.add(cab);
  }

  // Control Room 3D-CAD / Printables Diorama Inspection Table (South-West corner at xLocal = -5.6, zLocal = +2.6)
  const dioramaPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.92, 2.0), deskMat);
  dioramaPlinth.position.set(-5.6, 2.46, 2.6);
  group.add(dioramaPlinth);
  colliders.push({
    minX: worldOrigin.x - 6.65,
    maxX: worldOrigin.x - 4.55,
    minZ: worldOrigin.z + 1.55,
    maxZ: worldOrigin.z + 3.65,
    minY: 2.0,
    maxY: 4.5,
  });

  const dioramaPlaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.38),
    new THREE.MeshBasicMaterial({ map: createSignTexture('3D-CAD MODELL', 'PRINTABLES · STL / 3MF', '#f59e0b') })
  );
  dioramaPlaque.position.set(-4.58, 2.55, 2.6);
  dioramaPlaque.rotation.y = Math.PI / 2;
  dioramaPlaque.userData.controlAction = 'open_model_studio';
  dioramaPlaque.userData.label = '3D-CAD & Printables Studio öffnen';
  group.add(dioramaPlaque);
  interactables.push(dioramaPlaque);

  const dioramaAnchor = new THREE.Group();
  dioramaAnchor.position.set(-5.6, 2.93, 2.6);
  group.add(dioramaAnchor);

  addContactShadow(group, textures.contactShadowMap, 22, 16);

  return {
    group,
    powerDialMesh: dialKnob,
    pumpSwitchMesh: pumpSwitchPivot,
    valveWheelMesh: valveWheel,
    turbineSwitchMesh: turbPivot,
    genSwitchMesh: genPivot,
    scramButtonMesh: scramBtn,
    screenTextures,
    screenContexts,
    upgradeScreenMesh,
    upgradeScreenTex,
    upgradeScreenCtx,
    dialNeedles,
    dialCovers,
    warningLamps,
    dioramaAnchor,
    interactables,
  };
}

export function buildGridPylon(textures: ProceduralTextureSet): {
  group: THREE.Group;
  proceduralGroup: THREE.Group;
  cadSlotGroup: THREE.Group;
} {
  const group = new THREE.Group();
  const proceduralGroup = new THREE.Group();
  const cadSlotGroup = new THREE.Group();
  cadSlotGroup.visible = false;
  group.add(proceduralGroup, cadSlotGroup);

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, map: textures.steelMap, roughness: 0.38, metalness: 0.82, flatShading: true });
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, flatShading: true });

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.6, 2.2, 18, 4, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x7c8a99, wireframe: true })
  );
  body.position.y = 9;
  proceduralGroup.add(body);

  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 18.2, 6), steelMat);
    leg.position.set(sx * 1.1, 9, sz * 1.1);
    leg.rotation.z = sx * 0.065;
    leg.rotation.x = -sz * 0.065;
    leg.castShadow = true;
    proceduralGroup.add(leg);
  }

  for (const [yArm, width] of [
    [12.5, 7.6],
    [16.2, 5.8],
  ]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(width, 0.35, 0.45), steelMat);
    arm.position.y = yArm;
    proceduralGroup.add(arm);

    for (const xIns of [-width * 0.45, width * 0.45]) {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.9, 6), ceramicMat);
      ins.position.set(xIns, yArm - 0.55, 0);
      proceduralGroup.add(ins);
    }
  }
  return { group, proceduralGroup, cadSlotGroup };
}
