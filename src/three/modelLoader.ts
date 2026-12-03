import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import type { ProceduralTextureSet } from './textures';
import {
  computeNormalizedTransform,
  MODEL_FINISH_LABELS,
  MODEL_SLOTS,
  type ModelFinishId,
  type SlotAssignment,
} from './modelCatalog';

export interface LoadedCadResult {
  root: THREE.Group;
  triangleCount: number;
  sizeMeters: { x: number; y: number; z: number };
  firstGeometry?: THREE.BufferGeometry;
  firstMaterial?: THREE.Material;
}

export function createLowPolyMaterial(
  finish: ModelFinishId,
  textures: ProceduralTextureSet
): THREE.MeshStandardMaterial {
  const spec = MODEL_FINISH_LABELS[finish] ?? MODEL_FINISH_LABELS.industrial_steel;
  if (finish === 'industrial_steel') {
    return new THREE.MeshStandardMaterial({
      color: 0xdbe3ec,
      map: textures.steelMap,
      roughnessMap: textures.steelRoughness,
      roughness: spec.roughness,
      metalness: spec.metalness,
      flatShading: true,
    });
  }
  if (finish === 'reinforced_concrete') {
    return new THREE.MeshStandardMaterial({
      color: 0xc2c8d0,
      map: textures.concreteMap,
      roughness: spec.roughness,
      metalness: spec.metalness,
      flatShading: true,
      side: THREE.DoubleSide,
    });
  }
  if (finish === 'cherenkov_glass') {
    return new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      roughness: 0.24,
      metalness: 0.3,
      flatShading: true,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: spec.colorHex,
    roughness: spec.roughness,
    metalness: spec.metalness,
    flatShading: true,
    side: THREE.DoubleSide,
  });
}

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.round(geo.index.count / 3);
  const pos = geo.attributes.position;
  return pos ? Math.round(pos.count / 3) : 0;
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (!obj.geometry?.userData?.isSharedCache) {
        obj.geometry?.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m || m.userData?.isSharedMaterial) continue;
        m.dispose();
      }
    }
  });
}

const stlLoader = new STLLoader();
const objLoader = new OBJLoader();
const gltfLoader = new GLTFLoader();
const threeMfLoader = new ThreeMFLoader();

const rawStlBufferCache = new Map<string, Promise<ArrayBuffer>>();
const normalizedStlGeoCache = new Map<string, Promise<THREE.BufferGeometry>>();

async function fetchArrayBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Modell konnte nicht geladen werden (HTTP ${res.status})`);
  }
  return res.arrayBuffer();
}

function getCachedBuffer(fetchUrl: string): Promise<ArrayBuffer> {
  if (fetchUrl.startsWith('blob:')) {
    return fetchArrayBuffer(fetchUrl);
  }
  let pending = rawStlBufferCache.get(fetchUrl);
  if (!pending) {
    pending = fetchArrayBuffer(fetchUrl).catch((err) => {
      rawStlBufferCache.delete(fetchUrl);
      throw err;
    });
    rawStlBufferCache.set(fetchUrl, pending);
  }
  return pending;
}

/**
 * Loads and bakes a normalized, ground-pivoted single BufferGeometry for InstancedMesh or shared meshes
 * (e.g. Reactor cores, Trees, Pylons, Pumps).
 */
export function loadSharedNormalizedStlGeometry(
  url: string,
  targetHeightMeters: number,
  maxFootprintMeters: number,
  zUp = true,
  scaleMultiplier = 1
): Promise<THREE.BufferGeometry> {
  const key = `${url}|${targetHeightMeters}|${maxFootprintMeters}|${zUp}|${scaleMultiplier}`;
  let cached = normalizedStlGeoCache.get(key);
  if (!cached) {
    cached = (async () => {
      const isExternalHttp = /^https:\/\//i.test(url);
      const fetchUrl = isExternalHttp
        ? `/api/models/fetch-remote?url=${encodeURIComponent(url)}`
        : url;
      const buf = await getCachedBuffer(fetchUrl);
      const geom = stlLoader.parse(buf);
      if (zUp) {
        geom.rotateX(-Math.PI / 2);
      }
      geom.computeBoundingBox();
      const box = geom.boundingBox!;
      const tf = computeNormalizedTransform(
        {
          minX: box.min.x,
          maxX: box.max.x,
          minY: box.min.y,
          maxY: box.max.y,
          minZ: box.min.z,
          maxZ: box.max.z,
        },
        targetHeightMeters,
        maxFootprintMeters,
        scaleMultiplier
      );
      geom.scale(tf.scale, tf.scale, tf.scale);
      geom.translate(tf.offsetX, tf.offsetY, tf.offsetZ);
      geom.computeVertexNormals();
      geom.computeBoundingSphere();
      geom.userData.isSharedCache = true;
      return geom;
    })().catch((err) => {
      normalizedStlGeoCache.delete(key);
      throw err;
    });
    normalizedStlGeoCache.set(key, cached);
  }
  return cached;
}

export async function loadAndNormalizeCadModel(
  assignment: SlotAssignment,
  textures: ProceduralTextureSet,
  castShadow: boolean
): Promise<LoadedCadResult> {
  const slotMeta = MODEL_SLOTS[assignment.slotId];
  const rawPivot = new THREE.Group();
  let triangleCount = 0;

  const isExternalHttp = /^https:\/\//i.test(assignment.url);
  const fetchUrl = isExternalHttp
    ? `/api/models/fetch-remote?url=${encodeURIComponent(assignment.url)}`
    : assignment.url;

  const finishMat =
    assignment.finish !== 'original' ? createLowPolyMaterial(assignment.finish, textures) : null;

  if (assignment.format === 'stl') {
    const geom = await loadSharedNormalizedStlGeometry(
      assignment.url,
      slotMeta.targetHeightMeters,
      slotMeta.maxFootprintMeters,
      assignment.zUp,
      assignment.scaleMultiplier
    );
    triangleCount = countGeometryTriangles(geom);
    geom.computeBoundingBox();
    const box = geom.boundingBox!;
    const mat = finishMat ?? createLowPolyMaterial('industrial_steel', textures);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    const normalizedRoot = new THREE.Group();
    normalizedRoot.add(mesh);
    return {
      root: normalizedRoot,
      triangleCount,
      sizeMeters: {
        x: box.max.x - box.min.x,
        y: box.max.y - box.min.y,
        z: box.max.z - box.min.z,
      },
      firstGeometry: geom,
      firstMaterial: mat,
    };
  }

  if (assignment.format === 'obj') {
    const res = await fetch(fetchUrl);
    if (!res.ok) throw new Error(`OBJ konnte nicht geladen werden (HTTP ${res.status})`);
    const text = await res.text();
    const objGroup = objLoader.parse(text);
    objGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (!child.geometry.attributes.normal) {
          child.geometry.computeVertexNormals();
        }
        triangleCount += countGeometryTriangles(child.geometry);
        if (finishMat) {
          child.material = finishMat;
        }
        child.castShadow = castShadow;
        child.receiveShadow = true;
      }
    });
    rawPivot.add(objGroup);
  } else if (assignment.format === '3mf') {
    const buffer = await getCachedBuffer(fetchUrl);
    const threeMfGroup = threeMfLoader.parse(buffer);
    threeMfGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (!child.geometry.attributes.normal) {
          child.geometry.computeVertexNormals();
        }
        triangleCount += countGeometryTriangles(child.geometry);
        if (finishMat) {
          child.material = finishMat;
        }
        child.castShadow = castShadow;
        child.receiveShadow = true;
      }
    });
    rawPivot.add(threeMfGroup);
  } else {
    const buffer = await getCachedBuffer(fetchUrl);
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      gltfLoader.parse(buffer, '', resolve, reject);
    });
    gltf.scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        triangleCount += countGeometryTriangles(child.geometry);
        if (finishMat) {
          child.material = finishMat;
        }
        child.castShadow = castShadow;
        child.receiveShadow = true;
      }
    });
    rawPivot.add(gltf.scene);
  }

  if (assignment.zUp) {
    rawPivot.rotation.x = -Math.PI / 2;
  }
  rawPivot.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(rawPivot);
  const tf = computeNormalizedTransform(
    {
      minX: box.min.x,
      maxX: box.max.x,
      minY: box.min.y,
      maxY: box.max.y,
      minZ: box.min.z,
      maxZ: box.max.z,
    },
    slotMeta.targetHeightMeters,
    slotMeta.maxFootprintMeters,
    assignment.scaleMultiplier
  );

  const normalizedRoot = new THREE.Group();
  rawPivot.scale.setScalar(tf.scale);
  rawPivot.position.set(tf.offsetX, tf.offsetY, tf.offsetZ);
  normalizedRoot.add(rawPivot);

  return {
    root: normalizedRoot,
    triangleCount,
    sizeMeters: tf.resultingSize,
  };
}
