import * as THREE from 'three';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  doorId?: string;
}

export interface WalkableFloor {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  rampAxis?: 'x' | 'z'; // if sloped stair/ramp
}

export interface DoorHandle {
  id: string;
  label: string;
  kind: 'hinged' | 'sliding';
  autoOpenNear: boolean;
  isOpen: boolean;
  openProgress: number; // 0..1
  worldCenter: THREE.Vector3;
  hingePivot?: THREE.Group;
  leftLeaf?: THREE.Group;
  rightLeaf?: THREE.Group;
  ledMat: THREE.MeshStandardMaterial;
  swingAngle: number;
  slideDist: number;
  interactables: THREE.Object3D[];
}

export interface DoorSpec {
  id: string;
  label: string;
  kind: 'hinged' | 'sliding';
  autoOpenNear?: boolean;
  worldPos: THREE.Vector3;
  rotationY: number;
  width?: number;
  height?: number;
  swingAngle?: number;
  accentColor?: number;
}

export function buildInteractiveDoor(
  spec: DoorSpec,
  steelMat: THREE.Material,
  darkMat: THREE.Material
): { group: THREE.Group; handle: DoorHandle; closedCollider: ColliderBox } {
  const width = spec.width ?? 2.2;
  const height = spec.height ?? 2.75;
  const group = new THREE.Group();
  group.position.copy(spec.worldPos);
  group.rotation.y = spec.rotationY;

  const frameMat = darkMat;
  const leafMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor ?? 0x334155,
    roughness: 0.42,
    metalness: 0.65,
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.25,
    metalness: 0.9,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    roughness: 0.1,
    metalness: 0.25,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.3,
    roughness: 0.3,
  });

  // Door Frame Posts + Header
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, height + 0.15, 0.34), frameMat);
  postL.position.set(-width / 2 - 0.09, height / 2, 0);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.18, height + 0.15, 0.34), frameMat);
  postR.position.set(width / 2 + 0.09, height / 2, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.36, 0.22, 0.38), frameMat);
  lintel.position.set(0, height + 0.08, 0);
  group.add(postL, postR, lintel);

  // Access Control Keycard Reader Pillar / Box + LED
  for (const zSide of [-0.22, 0.22]) {
    const reader = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.08), frameMat);
    reader.position.set(width / 2 + 0.24, 1.32, zSide);
    group.add(reader);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), ledMat);
    led.position.set(width / 2 + 0.24, 1.4, zSide + (zSide > 0 ? 0.04 : -0.04));
    group.add(led);
  }

  const interactables: THREE.Object3D[] = [];
  let hingePivot: THREE.Group | undefined;
  let leftLeaf: THREE.Group | undefined;
  let rightLeaf: THREE.Group | undefined;

  if (spec.kind === 'hinged') {
    hingePivot = new THREE.Group();
    hingePivot.position.set(-width / 2, 0, 0);

    // 3 heavy steel barrel hinges
    for (const hy of [0.45, height * 0.5, height - 0.4]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.18, 10), steelMat);
      hinge.position.set(0, hy, 0.08);
      hingePivot.add(hinge);
    }

    const leaf = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, height - 0.04, 0.12), leafMat);
    leaf.position.set(width / 2, height / 2, 0);
    leaf.castShadow = true;
    leaf.userData.doorId = spec.id;
    leaf.userData.label = `${spec.label} öffnen/schließen`;
    hingePivot.add(leaf);
    interactables.push(leaf);

    // Steel kickplate & reinforcement rib
    const kick = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.35, 0.14), steelMat);
    kick.position.set(width / 2, 0.22, 0);
    kick.userData.doorId = spec.id;
    hingePivot.add(kick);

    // Porthole safety glass window + bezel
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.15, 16), steelMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(width * 0.52, height * 0.65, 0);
    hingePivot.add(bezel);
    const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 16), glassMat);
    pane.rotation.x = Math.PI / 2;
    pane.position.set(width * 0.52, height * 0.65, 0);
    hingePivot.add(pane);

    // Front & back stainless steel lever handles
    for (const zSide of [-0.09, 0.09]) {
      const escutcheon = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.03), handleMat);
      escutcheon.position.set(width - 0.22, 1.06, zSide);
      hingePivot.add(escutcheon);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.05), handleMat);
      lever.position.set(width - 0.3, 1.08, zSide + (zSide > 0 ? 0.03 : -0.03));
      lever.userData.doorId = spec.id;
      lever.userData.label = `${spec.label} öffnen/schließen`;
      hingePivot.add(lever);
      interactables.push(lever);
    }

    group.add(hingePivot);
  } else {
    // Automatic sliding twin industrial doors
    leftLeaf = new THREE.Group();
    rightLeaf = new THREE.Group();
    const halfW = width * 0.5;

    for (const [sideGroup, dir] of [
      [leftLeaf, -1],
      [rightLeaf, 1],
    ] as [THREE.Group, number][]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(halfW, height - 0.04, 0.09), leafMat);
      frame.position.set((dir * halfW) / 2, height / 2, 0);
      frame.userData.doorId = spec.id;
      frame.userData.label = `${spec.label} schalten`;
      sideGroup.add(frame);
      interactables.push(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(halfW - 0.24, height * 0.55, 0.11), glassMat);
      pane.position.set((dir * halfW) / 2, height * 0.58, 0);
      pane.userData.doorId = spec.id;
      sideGroup.add(pane);

      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.55, 0.14), handleMat);
      bar.position.set(dir * 0.14, 1.15, 0);
      sideGroup.add(bar);

      group.add(sideGroup);
    }

    // Overhead sensor bar
    const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.26), frameMat);
    sensor.position.set(0, height + 0.18, 0);
    group.add(sensor);
  }

  // Compute axis-aligned world bounding collider for closed door
  const halfExtentX = Math.abs(Math.cos(spec.rotationY)) * (width * 0.5) + Math.abs(Math.sin(spec.rotationY)) * 0.25;
  const halfExtentZ = Math.abs(Math.sin(spec.rotationY)) * (width * 0.5) + Math.abs(Math.cos(spec.rotationY)) * 0.25;

  const closedCollider: ColliderBox = {
    minX: spec.worldPos.x - halfExtentX,
    maxX: spec.worldPos.x + halfExtentX,
    minZ: spec.worldPos.z - halfExtentZ,
    maxZ: spec.worldPos.z + halfExtentZ,
    minY: spec.worldPos.y,
    maxY: spec.worldPos.y + height,
    doorId: spec.id,
  };

  const handle: DoorHandle = {
    id: spec.id,
    label: spec.label,
    kind: spec.kind,
    autoOpenNear: spec.autoOpenNear ?? spec.kind === 'sliding',
    isOpen: false,
    openProgress: 0,
    worldCenter: spec.worldPos.clone().add(new THREE.Vector3(0, height * 0.5, 0)),
    hingePivot,
    leftLeaf,
    rightLeaf,
    ledMat,
    swingAngle: spec.swingAngle ?? Math.PI * 0.52,
    slideDist: width * 0.46,
    interactables,
  };

  return { group, handle, closedCollider };
}
