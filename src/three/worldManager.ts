import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GamePhase, GaugeId, ReactorInstance, ReactorTypeId, SimulationState } from '../sim/types';
import { REACTOR_SPECS } from '../sim/catalog';
import {
  createProceduralTextures,
  createSignTexture,
  drawControlMonitorScreen,
  drawControlUpgradeBoard,
  drawRebuildSitePost,
  drawResearchTerminalScreen,
  type ProceduralTextureSet,
  type UpgradeBoardHitbox,
  type UpgradeBoardTab,
} from './textures';
import {
  createLowPolyMaterial,
  disposeObject3D,
  loadAndNormalizeCadModel,
  loadSharedNormalizedStlGeometry,
} from './modelLoader';
import {
  MODEL_SLOTS,
  REACTOR_CORE_STL_URLS,
  type ModelFinishId,
  type ModelSlotId,
  type SlotAssignment,
} from './modelCatalog';
import {
  buildControlRoomBuilding,
  buildCoolingTower,
  buildGridPylon,
  buildPumpHouse,
  buildReactorBuilding,
  buildResearchInstitute,
  buildTurbineHallAndMachinery,
  CONTROL_ROOM_WORLD_POS,
  PUMP_HOUSE_WORLD_POS,
  REACTOR_PAD_POSITIONS,
  RESEARCH_INSTITUTE_WORLD_POS,
  TURBINE_HALL_WORLD_POS,
  type ControlRoomVisualHandle,
  type ReactorVisualHandle,
  type ResearchInstituteHandle,
} from './models';
import type { ColliderBox, DoorHandle, WalkableFloor } from './doors';
import { getCoolingLoopHex, rebuildPlantPipeNetwork, type PipeNetworkHandles } from './piping';
import { PooledParticleSystem } from './particles';

const _vec3 = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();

export interface SlotStatusUpdate {
  loading: boolean;
  error: string | null;
  triangleCount?: number;
  sizeMeters?: { x: number; y: number; z: number };
}

export interface WorldCallbacks {
  onSelectReactor: (uid: string) => void;
  onControlAction: (action: string) => void;
  onUpgradeBoardAction: (action: UpgradeBoardHitbox['action']) => void;
  onOpenResearchTerminal: () => void;
  onOpenModelStudio: () => void;
  onModelSlotStatus: (slotId: ModelSlotId, status: SlotStatusUpdate) => void;
  onDoorToggle: (isOpen: boolean) => void;
  onHoverHint: (label: string | null) => void;
  onPointerLockChange: (locked: boolean) => void;
}

export class NuclearPlantWorld {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTextureSet;
  private particles: PooledParticleSystem;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private floodLights: THREE.PointLight[] = [];
  private explosionLight: THREE.PointLight;
  private explosionFlash = 0;
  private fog: THREE.FogExp2;

  private reactorVisuals = new Map<string, ReactorVisualHandle>();
  private coolingTowers: {
    group: THREE.Group;
    proceduralGroup: THREE.Group;
    cadSlotGroup: THREE.Group;
    steamAnchor: THREE.Vector3;
    defaultSteamY: number;
    worldPos: THREE.Vector3;
  }[] = [];
  private turbineHall: ReturnType<typeof buildTurbineHallAndMachinery>;
  private pumpHouse: ReturnType<typeof buildPumpHouse>;
  private researchInstitute: ResearchInstituteHandle;
  private controlRoom: ControlRoomVisualHandle;
  private plazaAnchor: THREE.Group;
  private plazaInteractables: THREE.Object3D[] = [];
  private slotLoadToken = new Map<ModelSlotId, number>();
  private gridPylons: { group: THREE.Group; proceduralGroup: THREE.Group; cadSlotGroup: THREE.Group }[] = [];
  private treeInstancedMesh: THREE.InstancedMesh | null = null;
  private treeFallbackGeo: THREE.BufferGeometry | null = null;
  private treeFallbackMat: THREE.MeshStandardMaterial | null = null;
  private vehicleAnchors: THREE.Group[] = [];
  private pipeGroup: THREE.Group;
  private pipeHandles?: PipeNetworkHandles;
  private neighborScorchMeshes: THREE.Mesh[] = [];
  private knownReactorStatus = new Map<string, string>();
  private lastPipeLayoutKey = '';
  private lastColliderStateKey = '';
  private nearbySmokeFactor = 0;
  private isNearMelted = false;

  private baseColliders: ColliderBox[] = [];
  private colliders: ColliderBox[] = [];
  private floors: WalkableFloor[] = [];
  private doors: DoorHandle[] = [];
  private doorInteractables: THREE.Object3D[] = [];
  private allInteractables: THREE.Object3D[] = [];

  private upgradeTab: UpgradeBoardTab = 'upgrades';
  private upgradeHitboxes: UpgradeBoardHitbox[] = [];
  private hoveredUpgradeBoxId: string | null = null;
  private upgradeBoardDirty = true;

  private shockwaves: { mesh: THREE.Mesh; age: number }[] = [];

  private raycaster = new THREE.Raycaster();
  private mouseNdc = new THREE.Vector2();
  private callbacks: WorldCallbacks;

  private gamePhase: GamePhase = 'title';
  private simState: SimulationState;

  // Strictly First-Person Human Locomotion State
  private fpPos = new THREE.Vector3(0, 2.0, 23.2);
  private fpEyeY = 2.0 + 1.72;
  private fpVelX = 0;
  private fpVelZ = 0;
  private fpYaw = 0;
  private fpPitch = -0.06;
  private stridePhase = 0;
  private bobWeight = 0;

  private keysHeld = new Set<string>();
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastHoverNdcX = 0;
  private lastHoverNdcY = 0;
  private lastHoverRaycastMs = 0;

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private steamSpawnAccum = 0;
  private monitorRefreshAccum = 0;
  private trauma = 0;
  private onTickSim: (dtSec: number) => void;

  constructor(
    container: HTMLElement,
    initialState: SimulationState,
    callbacks: WorldCallbacks,
    onTickSim: (dtSec: number) => void
  ) {
    this.simState = initialState;
    this.callbacks = callbacks;
    this.onTickSim = onTickSim;

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6d87a3);
    this.fog = new THREE.FogExp2(0x6d87a3, 0.004);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.12, 550);
    // Strictly First-Person camera from initial frame inside the Control Room
    this.camera.position.set(0, 3.72, 23.2);
    this.camera.lookAt(0, 3.2, 0);

    // Warm/Cool Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x9ac5f4, 0x3b4234, 0.76);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.05);
    this.sunLight.position.set(55, 68, 42);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 210;
    const d = 76;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.particles = new PooledParticleSystem(this.scene);
    this.pipeGroup = new THREE.Group();
    this.scene.add(this.pipeGroup);

    this.buildEnvironment();

    // Build Interconnected Walkable Facility Buildings
    this.turbineHall = buildTurbineHallAndMachinery(
      TURBINE_HALL_WORLD_POS,
      this.textures,
      this.colliders,
      this.floors,
      this.doors,
      this.doorInteractables
    );
    this.scene.add(this.turbineHall.group);

    this.pumpHouse = buildPumpHouse(
      PUMP_HOUSE_WORLD_POS,
      this.textures,
      this.colliders,
      this.floors,
      this.doors,
      this.doorInteractables
    );
    this.scene.add(this.pumpHouse.group);

    this.researchInstitute = buildResearchInstitute(
      RESEARCH_INSTITUTE_WORLD_POS,
      this.textures,
      this.colliders,
      this.floors,
      this.doors,
      this.doorInteractables
    );
    this.scene.add(this.researchInstitute.group);

    this.controlRoom = buildControlRoomBuilding(
      CONTROL_ROOM_WORLD_POS,
      this.textures,
      this.colliders,
      this.floors,
      this.doors,
      this.doorInteractables
    );
    this.scene.add(this.controlRoom.group);

    // Build 4 Cooling Towers along West & East banks
    const towerCoords: [number, number, number][] = [
      [-42, 0, -14],
      [-42, 0, -38],
      [40, 0, -14],
      [40, 0, -38],
    ];
    for (const [tx, ty, tz] of towerCoords) {
      const ct = buildCoolingTower(this.textures);
      ct.group.position.set(tx, ty, tz);
      this.scene.add(ct.group);
      const wp = new THREE.Vector3(tx, ty, tz);
      this.coolingTowers.push({
        group: ct.group,
        proceduralGroup: ct.proceduralGroup,
        cadSlotGroup: ct.cadSlotGroup,
        steamAnchor: ct.steamAnchor.clone().add(wp),
        defaultSteamY: ct.steamAnchor.y,
        worldPos: wp,
      });
    }

    // Outdoor South Plaza CAD Showcase Plinth (15.5, 0, 32.5)
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      map: this.textures.concreteMap,
      roughness: 0.85,
    });
    const plazaBase = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.6, 6.6), plazaMat);
    plazaBase.position.set(15.5, 0.3, 32.5);
    plazaBase.receiveShadow = true;
    plazaBase.castShadow = !this.isSoftwareGl;
    this.scene.add(plazaBase);
    this.colliders.push({
      minX: 15.5 - 3.35,
      maxX: 15.5 + 3.35,
      minZ: 32.5 - 3.35,
      maxZ: 32.5 + 3.35,
      minY: 0,
      maxY: 4.5,
    });
    const plazaSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.7),
      new THREE.MeshBasicMaterial({ map: createSignTexture('3D-CAD AUSSTELLUNG', 'PRINTABLES / STL IMPORT', '#f59e0b') })
    );
    plazaSign.position.set(15.5, 0.35, 35.84);
    plazaSign.userData.controlAction = 'open_model_studio';
    plazaSign.userData.label = '3D-CAD & Printables Studio öffnen';
    this.scene.add(plazaSign);
    this.plazaInteractables.push(plazaSign);

    this.plazaAnchor = new THREE.Group();
    this.plazaAnchor.position.set(15.5, 0.62, 32.5);
    this.scene.add(this.plazaAnchor);

    // Outdoor Yard Service Vehicles (3 low-poly utility trucks grounded on apron away from doors/paths)
    const vehicleSpots: [number, number, number, number][] = [
      [-11.5, 0, 33.5, 0.35],
      [-19.0, 0, 12.5, -0.7],
      [25.0, 0, 3.0, 2.1],
    ];
    for (const [vx, vy, vz, rotY] of vehicleSpots) {
      const anchor = new THREE.Group();
      anchor.position.set(vx, vy, vz);
      anchor.rotation.y = rotY;
      this.scene.add(anchor);
      this.vehicleAnchors.push(anchor);
      this.colliders.push({
        minX: vx - 2.1,
        maxX: vx + 2.1,
        minZ: vz - 1.5,
        maxZ: vz + 1.5,
        minY: 0,
        maxY: 3.2,
      });
    }

    // Build 4 High-Voltage Grid Pylons with cables anchored directly to rotated crossarm insulators
    const pylonCoords: [number, number, number][] = [
      [34, 0, -2],
      [58, 0, 10],
      [88, 0, 26],
      [122, 0, 44],
    ];
    const pylonRotY = -0.45;
    const pylonSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.7, flatShading: true });
    pylonCoords.forEach(([px, py, pz], idx) => {
      const pylon = buildGridPylon(this.textures);
      pylon.group.position.set(px, py, pz);
      pylon.group.rotation.y = pylonRotY;
      this.scene.add(pylon.group);
      this.gridPylons.push(pylon);

      if (idx > 0) {
        const prev = pylonCoords[idx - 1];
        for (const xArmOff of [-2.61, 2.61]) {
          const p0 = new THREE.Vector3(xArmOff, 15.2, 0)
            .applyAxisAngle(_up, pylonRotY)
            .add(new THREE.Vector3(prev[0], 0, prev[2]));
          const p2 = new THREE.Vector3(xArmOff, 15.2, 0)
            .applyAxisAngle(_up, pylonRotY)
            .add(new THREE.Vector3(px, 0, pz));
          const p1 = p0.clone().lerp(p2, 0.5);
          p1.y = 11.4;
          const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
          const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.06, 4, false), pylonSteel);
          this.scene.add(cable);
        }
      }
    });

    // Interior & Yard PointLights (capped cleanly at 4 total)
    const lightSpecs: [number, number, number, number, number, number][] = [
      [0, 6.2, 23, 0xdbeafe, 34, 24], // Control Room interior
      [0, 8.2, 4, 0xe0f2fe, 40, 34], // Turbine Hall interior
      [-28, 5.2, 4, 0xdbeafe, 24, 20], // Pump House interior
      [29, 4.8, 14, 0xe0f2fe, 26, 20], // Research Institute interior
    ];
    lightSpecs.forEach(([lx, ly, lz, col, inten, dist]) => {
      const pl = new THREE.PointLight(col, inten, dist, 1.6);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.floodLights.push(pl);
    });

    this.explosionLight = new THREE.PointLight(0xff6b1a, 0, 125, 1.3);
    this.explosionLight.position.set(0, 12, -20);
    this.scene.add(this.explosionLight);

    // Neighboring structure blast-soot scorch decals (visible when any reactor is melted)
    const scorchMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.98,
      transparent: true,
      opacity: 0.78,
    });
    const thScorch = new THREE.Mesh(new THREE.PlaneGeometry(16, 4.6), scorchMat);
    thScorch.position.set(0, 4.4, -2.76);
    thScorch.rotation.y = Math.PI;
    thScorch.visible = false;
    this.scene.add(thScorch);
    this.neighborScorchMeshes.push(thScorch);

    const crScorch = new THREE.Mesh(new THREE.PlaneGeometry(12, 1.3), scorchMat);
    crScorch.position.set(0, 2.7, 16.72);
    crScorch.rotation.y = Math.PI;
    crScorch.visible = false;
    this.scene.add(crScorch);
    this.neighborScorchMeshes.push(crScorch);

    // Snapshot fixed plant colliders before adding dynamic reactor pad colliders
    this.baseColliders = [...this.colliders];

    this.syncWithSimulation(initialState, true);
    this.refreshInteractableList();
    this.monitorRefreshAccum = 1.0;

    this.coolingTowers.forEach((ct) => {
      if (ct.group.visible) this.particles.prewarmTowerSteam(ct.steamAnchor, 22);
    });

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents(container);
    this.startLoop();
  }

  private refreshInteractableList() {
    const reactorInteractables: THREE.Object3D[] = [];
    this.reactorVisuals.forEach((rv) => {
      reactorInteractables.push(...rv.interactables);
    });
    this.allInteractables = [
      ...this.controlRoom.interactables,
      ...this.pumpHouse.interactables,
      ...this.researchInstitute.interactables,
      ...this.plazaInteractables,
      ...this.doorInteractables,
      ...reactorInteractables,
    ];
  }

  private rebuildActiveColliders(state: SimulationState) {
    this.colliders.length = 0;
    this.colliders.push(...this.baseColliders);
    for (const r of state.reactors) {
      const vis = this.reactorVisuals.get(r.uid);
      if (!vis) continue;
      const isMelted = r.status === 'melted';
      if (!isMelted) {
        this.colliders.push(...vis.intactColliders, vis.airlockDoorClosedCollider, vis.corePitCollider);
      } else if (r.rebuildStage === 'none' || r.rebuildStage === 'demolish' || r.rebuildStage === 'clear_debris') {
        this.colliders.push(...vis.ruinedColliders, vis.corePitCollider);
        for (let i = 0; i < vis.debrisPiles.length; i++) {
          if (vis.debrisPiles[i].group.visible) {
            this.colliders.push(vis.debrisPiles[i].collider);
          }
        }
      } else {
        // 'structure' or 'machinery': active construction enclosure
        this.colliders.push(...vis.intactColliders, vis.corePitCollider);
      }
    }
  }

  private async loadReactorCoreStl(typeId: ReactorTypeId, vis: ReactorVisualHandle) {
    const finishByType: Record<ReactorTypeId, ModelFinishId> = {
      PWR: 'industrial_steel',
      BWR: 'industrial_steel',
      PHWR: 'copper_bronze',
      RBMK: 'print_pla_slate',
      VVER: 'industrial_steel',
      AGR: 'reinforced_concrete',
    };
    try {
      const geom = await loadSharedNormalizedStlGeometry(REACTOR_CORE_STL_URLS[typeId], 6.0, 6.4, true, 1.0);
      if (this.disposed) return;
      while (vis.coreCadGroup.children.length > 0) {
        const ch = vis.coreCadGroup.children[0];
        vis.coreCadGroup.remove(ch);
        disposeObject3D(ch);
      }
      const mesh = new THREE.Mesh(geom, createLowPolyMaterial(finishByType[typeId], this.textures));
      mesh.castShadow = !this.isSoftwareGl;
      mesh.receiveShadow = true;
      vis.coreCadGroup.add(mesh);
      vis.coreCadGroup.visible = true;
      vis.coreProceduralGroup.visible = false;
    } catch {
      // Keep procedural fallback visible if STL fails
    }
  }

  public async applySlotAssignment(slotId: ModelSlotId, assignment: SlotAssignment | null) {
    const token = (this.slotLoadToken.get(slotId) ?? 0) + 1;
    this.slotLoadToken.set(slotId, token);

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const ch = grp.children[0];
        grp.remove(ch);
        disposeObject3D(ch);
      }
    };

    const restoreOverrideList = (cadSlots: THREE.Group[], procGroups: THREE.Group[]) => {
      for (let i = 0; i < cadSlots.length; i++) {
        clearGroup(cadSlots[i]);
        cadSlots[i].visible = false;
        if (procGroups[i]) procGroups[i].visible = true;
      }
    };

    if (!assignment) {
      if (slotId === 'control_diorama') clearGroup(this.controlRoom.dioramaAnchor);
      else if (slotId === 'research_vitrine') clearGroup(this.researchInstitute.vitrineAnchor);
      else if (slotId === 'plaza_monument') clearGroup(this.plazaAnchor);
      else if (slotId === 'cooling_tower_override') {
        for (const ct of this.coolingTowers) {
          clearGroup(ct.cadSlotGroup);
          ct.cadSlotGroup.visible = false;
          ct.proceduralGroup.visible = true;
          ct.steamAnchor.y = ct.worldPos.y + ct.defaultSteamY;
        }
      } else if (slotId === 'turbine_override') {
        restoreOverrideList(this.turbineHall.turbineCadSlots, this.turbineHall.turbineProceduralGroups);
      } else if (slotId === 'generator_override') {
        restoreOverrideList(this.turbineHall.generatorCadSlots, this.turbineHall.generatorProceduralGroups);
      } else if (slotId === 'transformer_override') {
        restoreOverrideList(this.turbineHall.transformerCadSlots, this.turbineHall.transformerProceduralGroups);
      } else if (slotId === 'pump_override') {
        restoreOverrideList(this.pumpHouse.pumpCadSlots, this.pumpHouse.pumpProceduralGroups);
      } else if (slotId === 'pylon_override') {
        restoreOverrideList(
          this.gridPylons.map((p) => p.cadSlotGroup),
          this.gridPylons.map((p) => p.proceduralGroup)
        );
      } else if (slotId === 'vehicle_override') {
        for (const va of this.vehicleAnchors) clearGroup(va);
      } else if (slotId === 'tree_override' && this.treeInstancedMesh && this.treeFallbackGeo && this.treeFallbackMat) {
        const prevGeo = this.treeInstancedMesh.geometry;
        const prevMat = this.treeInstancedMesh.material as THREE.Material;
        this.treeInstancedMesh.geometry = this.treeFallbackGeo;
        this.treeInstancedMesh.material = this.treeFallbackMat;
        if (prevGeo !== this.treeFallbackGeo && !prevGeo.userData?.isSharedCache) prevGeo.dispose();
        if (prevMat !== this.treeFallbackMat) prevMat.dispose();
      }
      this.callbacks.onModelSlotStatus(slotId, { loading: false, error: null });
      return;
    }

    this.callbacks.onModelSlotStatus(slotId, { loading: true, error: null });

    try {
      const loaded = await loadAndNormalizeCadModel(assignment, this.textures, !this.isSoftwareGl);
      if (this.disposed || this.slotLoadToken.get(slotId) !== token) {
        disposeObject3D(loaded.root);
        return;
      }

      const applyToSlots = (cadSlots: THREE.Group[], procGroups: THREE.Group[]) => {
        cadSlots.forEach((slotGrp, idx) => {
          clearGroup(slotGrp);
          slotGrp.add(idx === 0 ? loaded.root : loaded.root.clone());
          slotGrp.visible = true;
          if (procGroups[idx]) procGroups[idx].visible = false;
        });
      };

      if (slotId === 'control_diorama') {
        clearGroup(this.controlRoom.dioramaAnchor);
        this.controlRoom.dioramaAnchor.add(loaded.root);
      } else if (slotId === 'research_vitrine') {
        clearGroup(this.researchInstitute.vitrineAnchor);
        this.researchInstitute.vitrineAnchor.add(loaded.root);
      } else if (slotId === 'plaza_monument') {
        clearGroup(this.plazaAnchor);
        this.plazaAnchor.add(loaded.root);
      } else if (slotId === 'cooling_tower_override') {
        this.coolingTowers.forEach((ct, idx) => {
          clearGroup(ct.cadSlotGroup);
          ct.cadSlotGroup.add(idx === 0 ? loaded.root : loaded.root.clone());
          ct.cadSlotGroup.visible = true;
          ct.proceduralGroup.visible = false;
          ct.steamAnchor.y = ct.worldPos.y + loaded.sizeMeters.y;
        });
      } else if (slotId === 'turbine_override') {
        applyToSlots(this.turbineHall.turbineCadSlots, this.turbineHall.turbineProceduralGroups);
      } else if (slotId === 'generator_override') {
        applyToSlots(this.turbineHall.generatorCadSlots, this.turbineHall.generatorProceduralGroups);
      } else if (slotId === 'transformer_override') {
        applyToSlots(this.turbineHall.transformerCadSlots, this.turbineHall.transformerProceduralGroups);
      } else if (slotId === 'pump_override') {
        applyToSlots(this.pumpHouse.pumpCadSlots, this.pumpHouse.pumpProceduralGroups);
      } else if (slotId === 'pylon_override') {
        applyToSlots(
          this.gridPylons.map((p) => p.cadSlotGroup),
          this.gridPylons.map((p) => p.proceduralGroup)
        );
      } else if (slotId === 'vehicle_override') {
        this.vehicleAnchors.forEach((va, idx) => {
          clearGroup(va);
          va.add(idx === 0 ? loaded.root : loaded.root.clone());
        });
      } else if (slotId === 'tree_override' && this.treeInstancedMesh) {
        let nextGeo = loaded.firstGeometry;
        let nextMat = loaded.firstMaterial;
        if (!nextGeo) {
          loaded.root.updateMatrixWorld(true);
          loaded.root.traverse((obj) => {
            if (!nextGeo && obj instanceof THREE.Mesh) {
              const slotMeta = MODEL_SLOTS.tree_override;
              const cloned = obj.geometry.clone();
              cloned.applyMatrix4(obj.matrixWorld);
              cloned.computeBoundingBox();
              const b = cloned.boundingBox!;
              const sy = Math.max(0.001, b.max.y - b.min.y);
              const s = (slotMeta.targetHeightMeters * assignment.scaleMultiplier) / sy;
              cloned.scale(s, s, s);
              cloned.translate(0, -b.min.y * s, 0);
              cloned.computeVertexNormals();
              cloned.computeBoundingSphere();
              nextGeo = cloned;
              nextMat = createLowPolyMaterial(
                assignment.finish === 'original' ? 'forest_green' : assignment.finish,
                this.textures
              );
            }
          });
        }
        if (nextGeo) {
          const prevGeo = this.treeInstancedMesh.geometry;
          const prevMat = this.treeInstancedMesh.material as THREE.Material;
          this.treeInstancedMesh.geometry = nextGeo;
          this.treeInstancedMesh.material = nextMat ?? createLowPolyMaterial('forest_green', this.textures);
          this.treeInstancedMesh.computeBoundingSphere();
          if (prevGeo !== this.treeFallbackGeo && !prevGeo.userData?.isSharedCache) prevGeo.dispose();
          if (prevMat !== this.treeFallbackMat) prevMat.dispose();
        }
        disposeObject3D(loaded.root);
      }

      this.callbacks.onModelSlotStatus(slotId, {
        loading: false,
        error: null,
        triangleCount: loaded.triangleCount,
        sizeMeters: loaded.sizeMeters,
      });
    } catch (err) {
      if (this.disposed || this.slotLoadToken.get(slotId) !== token) return;
      const msg = err instanceof Error ? err.message : 'Modell konnte nicht geladen werden';
      this.callbacks.onModelSlotStatus(slotId, { loading: false, error: msg });
    }
  }

  private buildEnvironment() {
    const terrainGeo = new THREE.PlaneGeometry(420, 420, 48, 48);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);
      const hillFactor = Math.max(0, (dist - 70) / 80);
      const h =
        hillFactor *
        (Math.sin(x * 0.035) * Math.cos(z * 0.032) * 11 + Math.sin(x * 0.08 + z * 0.05) * 3.5 + 3.0);
      pos.setY(i, x < -62 ? Math.min(h, -1.8) : h - 0.15);
    }
    terrainGeo.computeVertexNormals();

    const terrain = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: this.textures.terrainMap,
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      })
    );
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // Cooling Reservoir River
    const riverGeo = new THREE.PlaneGeometry(36, 380);
    riverGeo.rotateX(-Math.PI / 2);
    const river = new THREE.Mesh(
      riverGeo,
      new THREE.MeshStandardMaterial({ color: 0x0f3b52, roughness: 0.16, metalness: 0.4, flatShading: true })
    );
    river.position.set(-76, -0.55, 0);
    this.scene.add(river);

    // Concrete Plant Apron (ground y = 0)
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(118, 0.2, 98),
      new THREE.MeshStandardMaterial({
        color: 0x737982,
        map: this.textures.concreteMap,
        roughness: 0.88,
        metalness: 0.04,
        flatShading: true,
      })
    );
    apron.position.set(0, -0.1, -10);
    apron.receiveShadow = true;
    this.scene.add(apron);

    // Paved Asphalt Service Walkways connecting all buildings coherently!
    const roadMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.asphaltMap, roughness: 0.86, flatShading: true });
    const spineWalkway = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 48), roadMat);
    spineWalkway.rotation.x = -Math.PI / 2;
    spineWalkway.position.set(0, 0.03, -24);
    spineWalkway.receiveShadow = true;
    this.scene.add(spineWalkway);

    const reactorCrossWalk1 = new THREE.Mesh(new THREE.PlaneGeometry(48, 4.5), roadMat);
    reactorCrossWalk1.rotation.x = -Math.PI / 2;
    reactorCrossWalk1.position.set(0, 0.035, -10.5);
    reactorCrossWalk1.receiveShadow = true;
    this.scene.add(reactorCrossWalk1);

    const reactorCrossWalk2 = new THREE.Mesh(new THREE.PlaneGeometry(48, 4.5), roadMat);
    reactorCrossWalk2.rotation.x = -Math.PI / 2;
    reactorCrossWalk2.position.set(0, 0.035, -31.5);
    reactorCrossWalk2.receiveShadow = true;
    this.scene.add(reactorCrossWalk2);

    // Walkway Pump House <-> Turbine Hall <-> Research Institute
    const westWalk = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.2), roadMat);
    westWalk.rotation.x = -Math.PI / 2;
    westWalk.position.set(-18.5, 0.03, 4);
    this.scene.add(westWalk);

    const eastWalk = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.2), roadMat);
    eastWalk.rotation.x = -Math.PI / 2;
    eastWalk.position.set(18.5, 0.03, 14);
    this.scene.add(eastWalk);

    const southPlaza = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), roadMat);
    southPlaza.rotation.x = -Math.PI / 2;
    southPlaza.position.set(0, 0.025, 36);
    this.scene.add(southPlaza);

    // Reactor Pad Hazard Borders
    const padMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: this.textures.hazardMap, roughness: 0.65, flatShading: true });
    for (const [px, , pz] of REACTOR_PAD_POSITIONS) {
      const ring = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.08, 15.2), padMat);
      ring.position.set(px, 0.04, pz);
      ring.receiveShadow = true;
      this.scene.add(ring);
    }

    // Perimeter Security Fence Posts & Connecting Horizontal Rails (South entry gate open between x=-10..+8)
    const postGeo = new THREE.CylinderGeometry(0.1, 0.1, 3.2, 6);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.8, flatShading: true });
    const postCoords: [number, number][] = [];
    for (let x = -58; x <= 58; x += 6) {
      postCoords.push([x, -58]);
      if (x !== -4 && x !== 2) {
        postCoords.push([x, 42]);
      }
    }
    for (let z = -52; z <= 36; z += 6) {
      postCoords.push([-58, z], [58, z]);
    }
    const posts = new THREE.InstancedMesh(postGeo, postMat, postCoords.length);
    postCoords.forEach(([x, z], idx) => {
      _dummy.position.set(x, 1.6, z);
      _dummy.scale.set(1, 1, 1);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      posts.setMatrixAt(idx, _dummy.matrix);
    });
    posts.computeBoundingSphere();
    this.scene.add(posts);

    const railSpans: [number, number, number, number][] = [
      [0, -58, 116, 0], // North wall
      [-34, 42, 48, 0], // South-West span (-58..-10)
      [33, 42, 50, 0], // South-East span (+8..+58)
      [-58, -8, 100, Math.PI / 2], // West wall
      [58, -8, 100, Math.PI / 2], // East wall
    ];
    for (const [rx, rz, len, rotY] of railSpans) {
      const spanGeo = new THREE.BoxGeometry(len, 0.08, 0.08);
      for (const railY of [1.4, 2.6]) {
        const rail = new THREE.Mesh(spanGeo, postMat);
        rail.position.set(rx, railY, rz);
        rail.rotation.y = rotY;
        this.scene.add(rail);
      }
    }

    // Perimeter Low-Poly Pine Forest (single InstancedMesh swappable with pine_tree_lowpoly.stl)
    const fallbackTreeGeo = new THREE.ConeGeometry(2.3, 8.8, 6);
    fallbackTreeGeo.translate(0, 4.4, 0);
    const fallbackTreeMat = new THREE.MeshStandardMaterial({
      color: 0x2f5e34,
      roughness: 0.86,
      flatShading: true,
    });
    this.treeFallbackGeo = fallbackTreeGeo;
    this.treeFallbackMat = fallbackTreeMat;

    const treeCount = 84;
    const trees = new THREE.InstancedMesh(fallbackTreeGeo, fallbackTreeMat, treeCount);
    const tint = new THREE.Color();

    for (let i = 0; i < treeCount; i++) {
      const ang = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.08;
      const dist = 74 + ((i * 23) % 58);
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const s = 0.85 + ((i * 19) % 30) / 100;
      const hillY =
        Math.max(0, (dist - 70) / 80) *
          (Math.sin(tx * 0.035) * Math.cos(tz * 0.032) * 11 + Math.sin(tx * 0.08 + tz * 0.05) * 3.5 + 3.0) -
        0.15;

      _dummy.position.set(tx, hillY, tz);
      _dummy.scale.set(s, s, s);
      _dummy.rotation.set(0, ang, 0);
      _dummy.updateMatrix();
      trees.setMatrixAt(i, _dummy.matrix);

      tint.setHSL(0.29 + ((i * 7) % 10) * 0.005, 0.25, 0.78 + ((i * 13) % 12) * 0.018);
      trees.setColorAt(i, tint);
    }
    trees.computeBoundingSphere();
    this.treeInstancedMesh = trees;
    this.scene.add(trees);
  }

  public syncWithSimulation(state: SimulationState, suppressExplosion = false) {
    this.simState = state;
    this.upgradeBoardDirty = true;

    let addedReactor = false;
    let colliderNeedsRebuild = false;

    for (const r of state.reactors) {
      let vis = this.reactorVisuals.get(r.uid);
      if (!vis) {
        const pad = REACTOR_PAD_POSITIONS[r.padIndex];
        vis = buildReactorBuilding(
          r.typeId,
          r.padIndex,
          new THREE.Vector3(pad[0], pad[1], pad[2]),
          this.textures,
          this.colliders,
          this.floors,
          this.doors,
          this.doorInteractables
        );
        vis.group.userData.reactorUid = r.uid;
        this.scene.add(vis.group);
        this.reactorVisuals.set(r.uid, vis);
        void this.loadReactorCoreStl(r.typeId, vis);
        this.knownReactorStatus.set(r.uid, r.status);
        addedReactor = true;
        colliderNeedsRebuild = true;
      }

      const prevStatus = this.knownReactorStatus.get(r.uid);
      const isMelted = r.status === 'melted';
      const newlyMelted = !suppressExplosion && prevStatus !== undefined && prevStatus !== 'melted' && isMelted;
      this.knownReactorStatus.set(r.uid, r.status);

      const stage = r.rebuildStage;
      const stageFrac = THREE.MathUtils.clamp(r.rebuildProgressPct / 100, 0, 1);

      // 1. Intact building vs Phase 3/4 thermal fissure stress vs Destroyed ruins vs 4-stage Construction
      const showIntact = !isMelted;
      const showRuins = isMelted && (stage === 'none' || stage === 'demolish' || stage === 'clear_debris');
      const showConstruction = isMelted && stage !== 'none';

      vis.intactStructureGroup.visible = showIntact;
      vis.intactRoofGroup.visible = showIntact;
      vis.phase4StressGroup.visible = showIntact && r.crisisPhase >= 3;
      if (vis.phase4StressGroup.visible) {
        vis.stressMat.emissiveIntensity = r.crisisPhase === 4 ? 2.4 : 0.9;
      }

      vis.destroyedBuildingGroup.visible = showRuins;
      if (showRuins) {
        if (stage === 'demolish') {
          vis.upperRuinParts.visible = stageFrac < 0.95;
          vis.upperRuinParts.scale.y = Math.max(0.05, 1 - stageFrac);
        } else if (stage === 'clear_debris') {
          vis.upperRuinParts.visible = false;
        } else {
          vis.upperRuinParts.visible = true;
          vis.upperRuinParts.scale.y = 1;
        }

        // Hide debris piles sequentially as debrisClearedPct increases
        const clearedCount = Math.floor((r.debrisClearedPct / 100) * vis.debrisPiles.length);
        for (let i = 0; i < vis.debrisPiles.length; i++) {
          vis.debrisPiles[i].group.visible = i >= clearedCount;
        }
        vis.magmaMat.emissiveIntensity = stage === 'none' ? 2.8 : 0.9;
      }

      vis.constructionGroup.visible = showConstruction;
      if (showConstruction) {
        if (stage === 'structure') {
          vis.risingStructureGroup.visible = true;
          vis.risingStructureGroup.scale.y = Math.max(0.08, stageFrac);
          vis.machineryDropGroup.visible = false;
        } else if (stage === 'machinery') {
          vis.risingStructureGroup.visible = true;
          vis.risingStructureGroup.scale.y = 1;
          vis.machineryDropGroup.visible = true;
          vis.machineryDropGroup.position.y = (1 - stageFrac) * 6.5;
        } else {
          vis.risingStructureGroup.visible = false;
          vis.machineryDropGroup.visible = false;
        }
      }

      vis.rebuildPostGroup.visible = isMelted;

      // Cherenkov core glow intensity scales with thermal %
      vis.cherenkovMat.emissiveIntensity = isMelted ? 0 : 0.4 + (r.actualThermalPct / 100) * 2.4;

      // Trigger dramatic AAA visual explosion ONLY on live transition into meltdown!
      if (newlyMelted) {
        this.triggerMeltdownVisuals(r.padIndex, vis);
      }

      // Live coolant pipe loop color indicator
      const pipeMatEntry = this.pipeHandles?.reactorMaterials.get(r.uid);
      if (pipeMatEntry && !showRuins) {
        pipeMatEntry.coldMat.color.setHex(getCoolingLoopHex(r.coolingState));
      }
    }

    if (addedReactor) {
      this.refreshInteractableList();
    }

    const anyMelted = state.reactors.some((r) => r.status === 'melted');
    for (const sc of this.neighborScorchMeshes) {
      sc.visible = anyMelted;
    }

    this.coolingTowers.forEach((ct, idx) => {
      ct.group.visible = idx < Math.min(4, state.upgrades.coolingTowers);
    });
    const newTowers = this.coolingTowers.filter((ct) => ct.group.visible).length;

    const pipeLayoutKey =
      `${newTowers}|` +
      state.reactors
        .map((r) => `${r.uid}:${r.status === 'melted' && (r.rebuildStage === 'none' || r.rebuildStage === 'demolish' || r.rebuildStage === 'clear_debris') ? 1 : 0}`)
        .join(',');

    if (pipeLayoutKey !== this.lastPipeLayoutKey || this.pipeGroup.children.length === 0) {
      this.lastPipeLayoutKey = pipeLayoutKey;
      const activeTowerPos = this.coolingTowers.filter((c) => c.group.visible).map((c) => c.worldPos);
      this.pipeHandles = rebuildPlantPipeNetwork(
        this.pipeGroup,
        state.reactors,
        activeTowerPos,
        this.textures,
        this.pipeHandles
      );
    }

    const colliderStateKey = state.reactors
      .map((r) => `${r.uid}:${r.status}:${r.rebuildStage}:${Math.floor(r.debrisClearedPct / 10)}`)
      .join('|');
    if (colliderNeedsRebuild || colliderStateKey !== this.lastColliderStateKey) {
      this.lastColliderStateKey = colliderStateKey;
      this.rebuildActiveColliders(state);
    }

    this.pumpHouse.pumpUnits.forEach((u, idx) => {
      u.visible = idx < Math.min(4, state.upgrades.coolingPumps + 1);
    });
    this.turbineHall.turbineModules.forEach((m, idx) => {
      m.visible = idx < Math.min(3, Math.ceil(state.upgrades.steamTurbines / 2) + (state.reactors.length > 1 ? 1 : 0));
    });
    this.turbineHall.generatorModules.forEach((m, idx) => {
      const vis = idx < Math.min(3, Math.ceil(state.upgrades.generators / 2) + (state.reactors.length > 1 ? 1 : 0));
      m.visible = vis;
      if (this.turbineHall.transformerModules[idx]) {
        this.turbineHall.transformerModules[idx].visible = vis;
      }
    });
    this.gridPylons.forEach((p, idx) => {
      p.group.visible = idx < Math.min(4, state.upgrades.powerGrid + 1);
    });

    const sel = state.reactors.find((r) => r.uid === state.selectedReactorUid) ?? state.reactors[0];
    if (sel) {
      this.controlRoom.powerDialMesh.rotation.y = -(sel.powerTargetPct / 100) * Math.PI * 1.5;
      this.controlRoom.pumpSwitchMesh.rotation.x = sel.pumpActive ? -0.45 : 0.45;
      this.controlRoom.valveWheelMesh.rotation.z = (sel.steamValvePct / 100) * Math.PI * 2;
      this.controlRoom.turbineSwitchMesh.rotation.x = sel.turbineEngaged ? -0.45 : 0.45;
      this.controlRoom.genSwitchMesh.rotation.x = sel.generatorEngaged ? -0.45 : 0.45;
      this.controlRoom.scramButtonMesh.position.y = sel.scramActive ? 3.31 : 3.38;

      this.pumpHouse.statusLedMats.forEach((mat) => {
        const hex =
          !sel.pumpActive || sel.coolingState === 'critical_loss'
            ? 0xef4444
            : sel.coolingState === 'cavitation' || sel.coolingState === 'degraded'
            ? 0xf59e0b
            : 0x22c55e;
        mat.color.setHex(hex);
        mat.emissive.setHex(hex);
      });

      this.controlRoom.dialCovers.forEach((cover, gId) => {
        cover.visible = !state.unlockedGauges.includes(gId);
      });
      this.setDialNeedle('reactor_power', sel.actualThermalPct / 100);
      this.setDialNeedle('electricity_output', sel.electricOutputMw / Math.max(100, REACTOR_SPECS[sel.typeId].maxThermalMw * 0.45));
      this.setDialNeedle('core_temperature', (sel.coreTempC - 40) / (REACTOR_SPECS[sel.typeId].meltdownTempC - 40));
      this.setDialNeedle('core_stress', sel.coreStressPct / 100);
      this.setDialNeedle('cooling_efficiency', sel.coolingEfficiencyPct / 100);
      this.setDialNeedle('coolant_flow', sel.coolantFlowKgS / 4200);
      this.setDialNeedle('steam_pressure', sel.steamPressureBar / REACTOR_SPECS[sel.typeId].maxPressureBar);
      this.setDialNeedle('turbine_efficiency', sel.turbineEfficiencyPct / 100);
      this.setDialNeedle('reactor_stability', sel.stabilityPct / 100);
      this.setDialNeedle('generator_status', sel.generatorEngaged ? 0.65 : 0.05);
      this.setDialNeedle('maintenance_status', sel.maintenanceHealthPct / 100);
      this.setDialNeedle('system_warnings', sel.crisisPhase >= 4 || sel.status === 'melted' ? 0.96 : sel.crisisPhase >= 2 ? 0.58 : 0.14);
    }
  }

  public getNearbySmokeFactor(): number {
    return this.nearbySmokeFactor;
  }

  public getIsNearMelted(): boolean {
    return this.isNearMelted;
  }

  private triggerMeltdownVisuals(padIndex: number, vis: ReactorVisualHandle) {
    const pad = REACTOR_PAD_POSITIONS[padIndex];
    _vec3.set(pad[0], pad[1], pad[2]);
    this.particles.triggerMeltdownExplosion(_vec3);
    this.explosionLight.position.set(pad[0], 15, pad[2]);
    this.explosionFlash = 1.0;
    this.trauma = 1.0;

    vis.shockwaveRing.visible = true;
    vis.shockwaveRing.scale.setScalar(1);
    (vis.shockwaveRing.material as THREE.MeshBasicMaterial).opacity = 0.95;
    this.shockwaves.push({ mesh: vis.shockwaveRing, age: 0 });
  }

  private setDialNeedle(id: GaugeId, fraction: number) {
    const needle = this.controlRoom.dialNeedles.get(id);
    if (!needle) return;
    const clamped = Math.max(0, Math.min(1, fraction));
    needle.rotation.z = THREE.MathUtils.degToRad(135 - clamped * 270);
  }

  public spawnInsideControlRoom() {
    this.fpPos.set(0, 2.0, 23.2);
    this.fpEyeY = 2.0 + 1.72;
    this.fpVelX = 0;
    this.fpVelZ = 0;
    this.fpYaw = 0;
    this.fpPitch = -0.06;
    this.camera.position.set(this.fpPos.x, this.fpEyeY, this.fpPos.z);
    this.applyCameraLook();
  }

  private applyCameraLook() {
    _vec3.set(
      this.camera.position.x - Math.sin(this.fpYaw) * Math.cos(this.fpPitch),
      this.camera.position.y + Math.sin(this.fpPitch),
      this.camera.position.z - Math.cos(this.fpYaw) * Math.cos(this.fpPitch)
    );
    this.camera.lookAt(_vec3);
    this.camera.updateMatrixWorld();
  }

  public requestPointerLock() {
    if (document.pointerLockElement !== this.renderer.domElement) {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  public setGamePhase(phase: GamePhase) {
    const prev = this.gamePhase;
    this.gamePhase = phase;
    if (phase === 'playing') {
      // Snap into Control Room when entering from title or whenever still at exterior overview height
      if (prev === 'title' || this.camera.position.y > 14) {
        this.spawnInsideControlRoom();
      }
    } else if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
  }

  public addCameraTrauma(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private getFloorHeightAt(x: number, z: number, currentFootY: number): number {
    let bestY = 0;
    for (const f of this.floors) {
      if (x >= f.minX - 0.15 && x <= f.maxX + 0.15 && z >= f.minZ - 0.15 && z <= f.maxZ + 0.15) {
        let fy = f.yStart;
        if (f.rampAxis === 'z') {
          const t = THREE.MathUtils.clamp((z - f.minZ) / Math.max(0.01, f.maxZ - f.minZ), 0, 1);
          fy = THREE.MathUtils.lerp(f.yStart, f.yEnd, t);
        } else if (f.rampAxis === 'x') {
          const t = THREE.MathUtils.clamp((x - f.minX) / Math.max(0.01, f.maxX - f.minX), 0, 1);
          fy = THREE.MathUtils.lerp(f.yStart, f.yEnd, t);
        }
        // Only snap onto elevated floors within step-up reach (<= 1.1m above feet)
        if (fy <= currentFootY + 1.1 && fy > bestY) {
          bestY = fy;
        }
      }
    }
    return bestY;
  }

  private isBlockedXZ(x: number, z: number, footY: number): boolean {
    const r = 0.42;
    const headY = footY + 1.75;
    for (const box of this.colliders) {
      if (box.doorId) {
        const d = this.doors.find((dr) => dr.id === box.doorId);
        if (d && d.openProgress > 0.65) continue;
      }
      if (headY <= box.minY || footY + 0.42 >= box.maxY) continue;
      if (x + r > box.minX && x - r < box.maxX && z + r > box.minZ && z - r < box.maxZ) {
        return true;
      }
    }
    return false;
  }

  private handleRaycastInteraction(ndcX: number, ndcY: number, isClick: boolean): boolean {
    this.mouseNdc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.mouseNdc, this.camera);
    this.raycaster.far = 14;
    const hits = this.raycaster.intersectObjects(this.allInteractables, false);

    if (hits.length === 0) {
      if (this.hoveredUpgradeBoxId !== null) {
        this.hoveredUpgradeBoxId = null;
        this.upgradeBoardDirty = true;
      }
      this.renderer.domElement.style.cursor = 'default';
      this.callbacks.onHoverHint(null);
      return false;
    }

    const hit = hits[0];
    const obj = hit.object;

    // 1. Check 3D Wall Upgrade Touchscreen UV interaction
    if (obj.userData.isUpgradeScreen && hit.uv) {
      const u = hit.uv.x;
      const v = hit.uv.y;
      const box = this.upgradeHitboxes.find((b) => u >= b.uMin && u <= b.uMax && v >= b.vMin && v <= b.vMax);
      if (box) {
        if (this.hoveredUpgradeBoxId !== box.id) {
          this.hoveredUpgradeBoxId = box.id;
          this.upgradeBoardDirty = true;
        }
        this.renderer.domElement.style.cursor = 'pointer';
        this.callbacks.onHoverHint(box.label);
        if (isClick) {
          if (box.action.kind === 'tab') {
            this.upgradeTab = box.action.tab;
            this.upgradeBoardDirty = true;
          }
          this.callbacks.onUpgradeBoardAction(box.action);
          this.upgradeBoardDirty = true;
        }
        return true;
      }
    } else if (this.hoveredUpgradeBoxId !== null) {
      this.hoveredUpgradeBoxId = null;
      this.upgradeBoardDirty = true;
    }

    // 2. Check Interactive Doors (only within reach <= 4.5m so doors behind desks don't intercept)
    if (obj.userData.doorId && hit.distance <= 4.5) {
      const door = this.doors.find((d) => d.id === obj.userData.doorId);
      if (door) {
        this.renderer.domElement.style.cursor = 'pointer';
        this.callbacks.onHoverHint(`[E / Klick] ${door.label}`);
        if (isClick) {
          door.isOpen = !door.isOpen;
          this.callbacks.onDoorToggle(door.isOpen);
        }
        return true;
      }
    }

    // 3. Check Research Terminal, 3D-CAD Studio & 3D Switches / Valves
    if (obj.userData.controlAction) {
      this.renderer.domElement.style.cursor = 'pointer';
      this.callbacks.onHoverHint(`[E / Klick] ${obj.userData.label}`);
      if (isClick) {
        if (obj.userData.controlAction === 'open_research_terminal') {
          this.callbacks.onOpenResearchTerminal();
        } else if (obj.userData.controlAction === 'open_model_studio') {
          this.callbacks.onOpenModelStudio();
        } else {
          this.callbacks.onControlAction(obj.userData.controlAction as string);
        }
      }
      return true;
    }

    this.renderer.domElement.style.cursor = 'default';
    this.callbacks.onHoverHint(null);
    return false;
  }

  private bindEvents(container: HTMLElement) {
    const onResize = () => {
      if (this.disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.renderer.render(this.scene, this.camera);
    };
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      this.keysHeld.add(e.code);

      if (this.gamePhase === 'playing') {
        if (e.code === 'KeyE') {
          // Center crosshair interaction with doors, switches, upgrade panel, research terminal
          const hit = this.handleRaycastInteraction(0, 0, true);
          if (!hit) {
            // Also allow pressing E near any hinged door within 3.2m
            const nearDoor = this.doors.find(
              (d) => !d.autoOpenNear && d.worldCenter.distanceTo(this.camera.position) < 3.4
            );
            if (nearDoor) {
              nearDoor.isOpen = !nearDoor.isOpen;
              this.callbacks.onDoorToggle(nearDoor.isOpen);
            }
          }
        } else if (e.code === 'KeyL') {
          if (document.pointerLockElement === this.renderer.domElement) {
            document.exitPointerLock?.();
          } else {
            this.requestPointerLock();
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keysHeld.delete(e.code);
    };
    const onBlur = () => {
      this.keysHeld.clear();
      this.isDraggingLook = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    const canvas = this.renderer.domElement;
    const onPointerLockChange = () => {
      this.callbacks.onPointerLockChange(document.pointerLockElement === canvas);
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);

    const onPointerDown = (e: PointerEvent) => {
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.gamePhase === 'playing' && document.pointerLockElement !== canvas) {
        this.isDraggingLook = true;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.gamePhase !== 'playing') return;

      if (document.pointerLockElement === canvas) {
        this.fpYaw -= e.movementX * 0.0024;
        this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - e.movementY * 0.0024, -1.15, 1.05);
        this.applyCameraLook();
      } else if (this.isDraggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.fpYaw -= dx * 0.004;
        this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - dy * 0.004, -1.15, 1.05);
        this.applyCameraLook();
      }

      const rect = canvas.getBoundingClientRect();
      this.lastHoverNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.lastHoverNdcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (!this.isDraggingLook && document.pointerLockElement !== canvas) {
        this.handleRaycastInteraction(this.lastHoverNdcX, this.lastHoverNdcY, false);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      this.isDraggingLook = false;
      if (this.gamePhase !== 'playing') return;

      if (document.pointerLockElement === canvas) {
        this.handleRaycastInteraction(0, 0, true);
        return;
      }

      const moved = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      if (moved > 6) return;

      const rect = canvas.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.handleRaycastInteraction(ndcX, ndcY, true);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    this.cleanupListeners = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }

  private cleanupListeners: () => void = () => {};

  private updateAtmosphereAndLighting(timeHours: number) {
    const sunAngle = ((timeHours - 6) / 24) * Math.PI * 2;
    const elev = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle) * 85;
    const sunY = Math.max(8, elev * 80);
    this.sunLight.position.set(sunX, sunY, 42);

    const daylight = THREE.MathUtils.clamp((elev + 0.15) / 0.85, 0, 1);
    const dusk = THREE.MathUtils.clamp(1 - Math.abs(elev) * 4.5, 0, 1);

    const daySky = new THREE.Color(0x6d93ba);
    const duskSky = new THREE.Color(0xb86f52);
    const nightSky = new THREE.Color(0x0b1220);

    const skyCol = nightSky.clone().lerp(daySky, daylight).lerp(duskSky, dusk * 0.6);
    if (this.simState.weather === 'rain') skyCol.lerp(new THREE.Color(0x2d3a49), 0.55);
    else if (this.simState.weather === 'fog') skyCol.lerp(new THREE.Color(0x7c8b99), 0.65);
    else if (this.simState.weather === 'snow') skyCol.lerp(new THREE.Color(0xaab8c8), 0.55);

    let maxSmokeProximity = 0;
    let nearMelted = false;
    for (const r of this.simState.reactors) {
      if (r.status === 'melted') {
        const pad = REACTOR_PAD_POSITIONS[r.padIndex];
        const dist = Math.hypot(this.camera.position.x - pad[0], this.camera.position.z - pad[2]);
        if (dist < 38) {
          nearMelted = true;
          const stageScale = r.rebuildStage === 'structure' || r.rebuildStage === 'machinery' ? 0.35 : 1.0;
          maxSmokeProximity = Math.max(maxSmokeProximity, (1 - dist / 38) * stageScale);
        }
      }
    }
    this.nearbySmokeFactor = maxSmokeProximity;
    this.isNearMelted = nearMelted;

    if (maxSmokeProximity > 0.01) {
      skyCol.lerp(new THREE.Color(0x2a292b), maxSmokeProximity * 0.45);
    }

    (this.scene.background as THREE.Color).copy(skyCol);
    this.fog.color.copy(skyCol);
    const baseFog =
      this.simState.weather === 'fog'
        ? 0.0155
        : this.simState.weather === 'rain' || this.simState.weather === 'snow'
        ? 0.0085
        : 0.0036;
    this.fog.density = baseFog + maxSmokeProximity * 0.022;

    this.sunLight.intensity = 0.28 + daylight * 1.95 * (this.simState.weather === 'clear' ? 1 : 0.55);
    this.sunLight.color.setHex(0xfff1d6).lerp(new THREE.Color(0xff9e6d), dusk * 0.7);
    this.hemiLight.intensity = 0.36 + daylight * 0.45;
  }

  private updateFirstPersonCameraAndMovement(dt: number, elapsedSec: number) {
    if (this.gamePhase === 'title') {
      // Strictly First-Person human-eye view inside Control Room looking north across SCADA console & yard
      const swayX = Math.sin(elapsedSec * 0.16) * 1.4;
      _targetPos.set(swayX, 3.72, 22.8);
      this.camera.position.lerp(_targetPos, 1 - Math.exp(-3 * dt));
      this.camera.lookAt(-swayX * 0.3, 3.2, 0);
      return;
    }

    // Human walking & sprint physics
    const sprint = this.keysHeld.has('ShiftLeft') || this.keysHeld.has('ShiftRight') ? 1.65 : 1.0;
    const maxSpeed = 4.6 * sprint;

    _forward.set(-Math.sin(this.fpYaw), 0, -Math.cos(this.fpYaw)).normalize();
    _right.crossVectors(_forward, _up).normalize();

    let wishX = 0;
    let wishZ = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) {
      wishX += _forward.x;
      wishZ += _forward.z;
    }
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) {
      wishX -= _forward.x;
      wishZ -= _forward.z;
    }
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) {
      wishX -= _right.x;
      wishZ -= _right.z;
    }
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) {
      wishX += _right.x;
      wishZ += _right.z;
    }

    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.01) {
      wishX = (wishX / wishLen) * maxSpeed;
      wishZ = (wishZ / wishLen) * maxSpeed;
    }

    // Smooth human acceleration / inertia
    const accel = wishLen > 0.01 ? 10.5 : 13.0;
    const blend = 1 - Math.exp(-accel * dt);
    this.fpVelX += (wishX - this.fpVelX) * blend;
    this.fpVelZ += (wishZ - this.fpVelZ) * blend;

    const nextX = THREE.MathUtils.clamp(this.fpPos.x + this.fpVelX * dt, -56, 56);
    const nextZ = THREE.MathUtils.clamp(this.fpPos.z + this.fpVelZ * dt, -56, 40);

    // Axis-separated sliding collision against walls, machines, and closed doors
    if (!this.isBlockedXZ(nextX, this.fpPos.z, this.fpPos.y)) {
      this.fpPos.x = nextX;
    } else {
      this.fpVelX = 0;
    }
    if (!this.isBlockedXZ(this.fpPos.x, nextZ, this.fpPos.y)) {
      this.fpPos.z = nextZ;
    } else {
      this.fpVelZ = 0;
    }

    // Smooth stair/catwalk vertical ground tracking
    const targetFloorY = this.getFloorHeightAt(this.fpPos.x, this.fpPos.z, this.fpPos.y);
    this.fpPos.y = THREE.MathUtils.damp(this.fpPos.y, targetFloorY, 14, dt);

    // Natural human stride head-bob & subtle lateral sway
    const horizSpeed = Math.hypot(this.fpVelX, this.fpVelZ);
    const isMoving = horizSpeed > 0.35;
    this.bobWeight = THREE.MathUtils.damp(this.bobWeight, isMoving ? Math.min(1, horizSpeed / 5.5) : 0, 8, dt);
    if (isMoving) {
      this.stridePhase += dt * (4.8 + horizSpeed * 0.95);
    }
    const bobY = Math.sin(this.stridePhase * 2) * 0.036 * this.bobWeight;
    const swayX = Math.cos(this.stridePhase) * 0.022 * this.bobWeight;

    const desiredEyeY = this.fpPos.y + 1.72 + bobY;
    this.fpEyeY = THREE.MathUtils.damp(this.fpEyeY, desiredEyeY, 18, dt);

    this.camera.position.set(
      this.fpPos.x + _right.x * swayX,
      this.fpEyeY,
      this.fpPos.z + _right.z * swayX
    );

    if (this.trauma > 0.001) {
      const shake = this.trauma * this.trauma * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.trauma = Math.max(0, this.trauma - dt * 0.8);
    }

    this.applyCameraLook();

    const nowMs = performance.now();
    if (this.gamePhase === 'playing' && nowMs - this.lastHoverRaycastMs >= 65) {
      this.lastHoverRaycastMs = nowMs;
      if (document.pointerLockElement === this.renderer.domElement) {
        this.handleRaycastInteraction(0, 0, false);
      } else {
        this.handleRaycastInteraction(this.lastHoverNdcX, this.lastHoverNdcY, false);
      }
    }
  }

  private updateDoorsAndAnimations(dt: number, elapsedSec: number) {
    // 1. Update Automatic Sliding & Manual Hinged Doors
    for (const door of this.doors) {
      if (door.autoOpenNear && this.gamePhase === 'playing') {
        const dist = door.worldCenter.distanceTo(this.camera.position);
        door.isOpen = dist < 3.6;
      }
      const target = door.isOpen ? 1 : 0;
      door.openProgress = THREE.MathUtils.damp(door.openProgress, target, 8, dt);

      if (door.kind === 'hinged' && door.hingePivot) {
        door.hingePivot.rotation.y = door.openProgress * door.swingAngle;
      } else if (door.kind === 'sliding' && door.leftLeaf && door.rightLeaf) {
        door.leftLeaf.position.x = -door.openProgress * door.slideDist;
        door.rightLeaf.position.x = door.openProgress * door.slideDist;
      }

      door.ledMat.color.setHex(door.isOpen ? 0x22c55e : 0xf59e0b);
      door.ledMat.emissive.setHex(door.isOpen ? 0x22c55e : 0xf59e0b);
    }

    // 2. Explosion flash & expanding shockwave rings
    if (this.explosionFlash > 0.01) {
      this.explosionFlash = Math.max(0, this.explosionFlash - dt * 0.48);
      this.explosionLight.intensity = this.explosionFlash * 320;
    } else {
      this.explosionLight.intensity = 0;
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      const scale = 1 + sw.age * 30;
      sw.mesh.scale.setScalar(scale);
      const mat = sw.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.9 - sw.age * 0.55);
      if (sw.age > 1.65) {
        sw.mesh.visible = false;
        this.shockwaves.splice(i, 1);
      }
    }

    // 3. Spin turbines, pump flywheels, animate cooling loops, crane & crisis warning lamps
    const activeReactors = this.simState.reactors;
    const avgRpm =
      activeReactors.length > 0
        ? activeReactors.reduce((acc, r) => acc + r.turbineRpm, 0) / activeReactors.length
        : 0;
    const sel = activeReactors.find((r) => r.uid === this.simState.selectedReactorUid) ?? activeReactors[0];
    const pumpSpeedMult = sel && sel.pumpActive ? Math.max(0.2, sel.pumpSpeedPct / 100) : 0;

    const rotRad = (avgRpm / 3000) * 18 * dt;
    for (const rotor of this.turbineHall.turbineRotors) {
      rotor.rotation.x += rotRad;
    }
    if (activeReactors.some((r) => r.pumpActive && r.status !== 'melted')) {
      for (const fw of this.pumpHouse.flywheels) {
        fw.rotation.y += (5 + pumpSpeedMult * 10) * dt;
      }
    }

    // Animated coolant / steam flow spheres along CatmullRomCurve3 pipe runs (zero allocation)
    if (this.pipeHandles) {
      const avgFlow =
        activeReactors.length > 0
          ? activeReactors.reduce((acc, r) => acc + (r.status === 'melted' ? 0 : r.primaryLoopFlowKgS), 0) /
            activeReactors.length
          : 0;
      for (const node of this.pipeHandles.flowNodes) {
        let flowSpeed = avgFlow / 1800;
        if (node.reactorUid) {
          const rMatch = activeReactors.find((r) => r.uid === node.reactorUid);
          if (!rMatch || rMatch.status === 'melted') {
            node.mesh.visible = false;
            continue;
          }
          flowSpeed =
            node.kind === 'cold'
              ? rMatch.primaryLoopFlowKgS / 1500
              : (rMatch.steamPressureBar / 70) * (rMatch.steamValvePct / 100) * 1.4;
        }
        if (flowSpeed <= 0.04) {
          node.mesh.visible = false;
          continue;
        }
        node.mesh.visible = true;
        const u = (elapsedSec * Math.min(2.2, flowSpeed * 0.48) + node.phaseOffset) % 1;
        node.curve.getPointAt(u, _vec3);
        node.mesh.position.copy(_vec3);
      }
    }

    // Research server rack LED pulse & CAD turntable inspection rotation
    this.researchInstitute.serverLeds.forEach((led, i) => {
      led.emissiveIntensity = Math.sin(elapsedSec * 6 + i * 1.4) > 0 ? 1.8 : 0.4;
    });
    this.controlRoom.dioramaAnchor.rotation.y += 0.28 * dt;
    this.researchInstitute.vitrineAnchor.rotation.y += 0.35 * dt;

    const blink = Math.sin(elapsedSec * 5) > 0 ? 2.2 : 0.3;
    const critBlink = Math.sin(elapsedSec * 14) > 0 ? 3.2 : 0.2;
    let highestPhase = 1;
    let anyMelted = false;

    for (const r of activeReactors) {
      if (r.crisisPhase > highestPhase) highestPhase = r.crisisPhase;
      if (r.status === 'melted') anyMelted = true;

      const vis = this.reactorVisuals.get(r.uid);
      if (vis) {
        const mat = vis.beaconLight.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = r.crisisPhase >= 4 || r.status === 'melted' ? critBlink : blink;

        if (r.crisisPhase >= 4 && r.status !== 'melted') {
          vis.bayLightMat.color.setHex(0xef4444);
          vis.bayLightMat.emissive.setHex(0xef4444);
          vis.bayLightMat.emissiveIntensity = critBlink * 0.7;
        } else if (r.crisisPhase === 3 && r.status !== 'melted') {
          vis.bayLightMat.color.setHex(0xf59e0b);
          vis.bayLightMat.emissive.setHex(0xf59e0b);
          vis.bayLightMat.emissiveIntensity = 1.4;
        } else {
          vis.bayLightMat.color.setHex(0xe0f2fe);
          vis.bayLightMat.emissive.setHex(0xbae6fd);
          vis.bayLightMat.emissiveIntensity = 1.2;
        }

        if (r.status === 'melted' && r.rebuildActive) {
          vis.cranePivot.rotation.y = Math.sin(elapsedSec * 0.55 + r.padIndex) * 0.85;
        }
      }
    }

    // Emergency floodlight dip / amber-red flicker during Phase 4 or post-meltdown
    this.floodLights.forEach((pl, idx) => {
      const baseInt = idx === 1 ? 40 : idx === 0 ? 34 : 25;
      if (anyMelted || highestPhase >= 4) {
        const flicker = 0.45 + 0.35 * Math.sin(elapsedSec * (9 + idx * 2.3));
        pl.intensity = baseInt * flicker;
        pl.color.setHex(idx === 1 || anyMelted ? 0xfca5a5 : 0xfde68a);
      } else {
        pl.intensity = baseInt;
        pl.color.setHex(idx === 0 || idx === 2 ? 0xdbeafe : 0xe0f2fe);
      }
    });

    this.controlRoom.warningLamps.forEach((lamp, i) => {
      const mat = lamp.material as THREE.MeshStandardMaterial;
      if (highestPhase >= 4 || anyMelted) {
        mat.emissive.setHex(0xef4444);
        mat.emissiveIntensity = i >= 2 ? critBlink : 2.0;
      } else if (highestPhase >= 2 && i < highestPhase) {
        mat.emissive.setHex(0xf59e0b);
        mat.emissiveIntensity = 1.6;
      } else {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
    });

    // 4. Particles (cooling towers, crisis venting, disaster smoke/dust, construction sparks)
    const totalThermalNorm = Math.min(
      1.6,
      activeReactors.reduce((acc, r) => acc + r.actualThermalPct / 100, 0) /
        Math.max(1, this.coolingTowers.filter((c) => c.group.visible).length)
    );
    this.steamSpawnAccum += dt;
    if (this.steamSpawnAccum >= 0.22) {
      this.steamSpawnAccum = 0;
      const steamIntensity = Math.max(0.15, totalThermalNorm);
      for (const ct of this.coolingTowers) {
        if (ct.group.visible) {
          this.particles.spawnSteam(ct.steamAnchor, steamIntensity, false);
        }
      }
      for (const r of activeReactors) {
        const pad = REACTOR_PAD_POSITIONS[r.padIndex];
        _vec3.set(pad[0], 0, pad[2]);
        if (r.status === 'melted') {
          this.particles.spawnDisasterSmokeAndDust(_vec3, r.rebuildStage);
          if (r.rebuildActive) {
            this.particles.spawnConstructionSparks(_vec3, r.rebuildStage);
          }
        } else if (r.crisisPhase >= 2 || r.emergencyReliefActive) {
          this.particles.spawnCrisisVenting(_vec3, r.crisisPhase, r.emergencyReliefActive);
        }
      }
    }
    this.particles.update(dt, this.simState.weather);

    // 5. Refresh 3D SCADA Monitors, Research Terminal Screen, Wall Upgrade Board & Rebuild Posts (~5 Hz)
    this.monitorRefreshAccum += dt;
    if (this.monitorRefreshAccum >= 0.2 || this.upgradeBoardDirty) {
      if (this.monitorRefreshAccum >= 0.2) {
        this.monitorRefreshAccum = 0;
        for (let s = 0; s < this.controlRoom.screenContexts.length; s++) {
          drawControlMonitorScreen(this.controlRoom.screenContexts[s], s, sel, this.simState);
          this.controlRoom.screenTextures[s].needsUpdate = true;
        }
        drawResearchTerminalScreen(this.researchInstitute.screenCtx, this.simState);
        this.researchInstitute.screenTex.needsUpdate = true;
        for (const r of activeReactors) {
          if (r.status === 'melted') {
            const vis = this.reactorVisuals.get(r.uid);
            if (vis) {
              drawRebuildSitePost(vis.rebuildPostCtx, r, this.simState.cash);
              vis.rebuildPostTex.needsUpdate = true;
            }
          }
        }
        this.upgradeBoardDirty = true;
      }
      if (this.upgradeBoardDirty) {
        this.upgradeBoardDirty = false;
        this.upgradeHitboxes = drawControlUpgradeBoard(
          this.controlRoom.upgradeScreenCtx,
          this.simState,
          this.upgradeTab,
          this.hoveredUpgradeBoxId
        );
        this.controlRoom.upgradeScreenTex.needsUpdate = true;
      }
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTimeMs) / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(rawDt, 0.05);

      if (this.gamePhase === 'playing') {
        this.onTickSim(dt);
      }
      this.updateAtmosphereAndLighting(this.simState.timeOfDayHours);
      this.updateFirstPersonCameraAndMovement(dt, now / 1000);
      this.updateDoorsAndAnimations(dt, now / 1000);

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    // Initial immediate render so first frame is never blank
    this.updateAtmosphereAndLighting(this.simState.timeOfDayHours);
    this.updateFirstPersonCameraAndMovement(0.016, performance.now() / 1000);
    this.updateDoorsAndAnimations(0.016, performance.now() / 1000);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    disposeObject3D(this.controlRoom.dioramaAnchor);
    disposeObject3D(this.researchInstitute.vitrineAnchor);
    disposeObject3D(this.plazaAnchor);
    for (const ct of this.coolingTowers) disposeObject3D(ct.cadSlotGroup);
    for (const grp of this.turbineHall.turbineCadSlots) disposeObject3D(grp);
    for (const grp of this.turbineHall.generatorCadSlots) disposeObject3D(grp);
    for (const grp of this.turbineHall.transformerCadSlots) disposeObject3D(grp);
    for (const grp of this.pumpHouse.pumpCadSlots) disposeObject3D(grp);
    for (const py of this.gridPylons) disposeObject3D(py.cadSlotGroup);
    for (const va of this.vehicleAnchors) disposeObject3D(va);
    this.reactorVisuals.forEach((rv) => {
      disposeObject3D(rv.coreCadGroup);
      rv.rebuildPostTex.dispose();
    });
    if (this.pipeHandles) {
      for (const d of this.pipeHandles.disposeList) d.dispose();
    }
    if (this.treeInstancedMesh) {
      if (!this.treeInstancedMesh.geometry.userData?.isSharedCache) this.treeInstancedMesh.geometry.dispose();
      const m = this.treeInstancedMesh.material;
      if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
      else m.dispose();
    }
    this.treeFallbackGeo?.dispose();
    this.treeFallbackMat?.dispose();
    this.particles.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
