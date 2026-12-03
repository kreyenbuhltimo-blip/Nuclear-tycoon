import * as THREE from 'three';
import type { CrisisPhase, RebuildStage, WeatherMode } from '../sim/types';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export type ParticleKind = 'steam' | 'smoke' | 'fire' | 'ember' | 'dust' | 'debris' | 'spark';

interface ParticleItem {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vr: number;
  age: number;
  maxAge: number;
  scale: number;
  kind: ParticleKind;
}

export class PooledParticleSystem {
  public readonly steamMesh: THREE.InstancedMesh;
  public readonly weatherMesh: THREE.InstancedMesh;

  private particles: ParticleItem[] = [];
  private readonly maxParticles = 640;
  private cursor = 0;

  private readonly maxWeather = 420;
  private weatherPositions: Float32Array;
  private weatherSpeeds: Float32Array;

  constructor(scene: THREE.Scene) {
    const puffGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.05,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.steamMesh = new THREE.InstancedMesh(puffGeo, puffMat, this.maxParticles);
    this.steamMesh.frustumCulled = false;
    this.steamMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.maxParticles * 3), 3);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        vr: 0,
        age: 99,
        maxAge: 1,
        scale: 0.001,
        kind: 'steam',
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.steamMesh.setMatrixAt(i, _dummy.matrix);
      this.steamMesh.setColorAt(i, _color.setRGB(1, 1, 1));
    }
    scene.add(this.steamMesh);

    const dropGeo = new THREE.BoxGeometry(0.06, 0.85, 0.06);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.weatherMesh = new THREE.InstancedMesh(dropGeo, dropMat, this.maxWeather);
    this.weatherMesh.frustumCulled = false;
    this.weatherMesh.visible = false;

    this.weatherPositions = new Float32Array(this.maxWeather * 3);
    this.weatherSpeeds = new Float32Array(this.maxWeather);
    for (let i = 0; i < this.maxWeather; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 140;
      this.weatherPositions[i * 3 + 1] = Math.random() * 45;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 140;
      this.weatherSpeeds[i] = 0.8 + Math.random() * 0.5;
    }
    scene.add(this.weatherMesh);
  }

  private alloc(): ParticleItem {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxParticles;
    p.rx = Math.random() * Math.PI * 2;
    p.ry = Math.random() * Math.PI * 2;
    p.vr = (Math.random() - 0.5) * 2.5;
    return p;
  }

  public prewarmTowerSteam(origin: THREE.Vector3, count = 20) {
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      const t = i / count;
      p.x = origin.x + t * 4.5 + (Math.random() - 0.5) * 2.2;
      p.y = origin.y + 0.5 + t * 18.0;
      p.z = origin.z + (Math.random() - 0.5) * 2.2;
      p.vx = (Math.random() - 0.3) * 1.4;
      p.vy = 2.8 + Math.random() * 1.4;
      p.vz = (Math.random() - 0.5) * 1.1;
      p.maxAge = 6.0;
      p.age = t * p.maxAge * 0.85;
      p.scale = 2.5 + Math.random() * 1.2;
      p.kind = 'steam';
    }
  }

  public spawnSteam(origin: THREE.Vector3, intensity: number, isSmoke = false) {
    if (intensity <= 0.02) return;
    const p = this.alloc();
    p.x = origin.x + (Math.random() - 0.5) * 2.4;
    p.y = origin.y + 0.5;
    p.z = origin.z + (Math.random() - 0.5) * 2.4;
    p.vx = (Math.random() - 0.3) * 1.4;
    p.vy = (isSmoke ? 4.2 : 2.6) + intensity * 2.8 + Math.random() * 1.2;
    p.vz = (Math.random() - 0.5) * 1.1;
    p.age = 0;
    p.maxAge = isSmoke ? 4.5 + Math.random() * 2 : 5.5 + Math.random() * 2.5;
    p.scale = (isSmoke ? 1.6 : 2.1) + intensity * 2.2;
    p.kind = isSmoke ? 'smoke' : 'steam';
  }

  public spawnCrisisVenting(origin: THREE.Vector3, phase: CrisisPhase, emergencyRelief: boolean) {
    if (emergencyRelief) {
      const jet = this.alloc();
      jet.x = origin.x + (Math.random() - 0.5) * 1.2;
      jet.y = origin.y + 10.6;
      jet.z = origin.z + 2.2 + (Math.random() - 0.5) * 1.0;
      jet.vx = (Math.random() - 0.5) * 1.2;
      jet.vy = 9.5 + Math.random() * 4.0;
      jet.vz = (Math.random() - 0.5) * 1.2;
      jet.age = 0;
      jet.maxAge = 2.6 + Math.random() * 0.9;
      jet.scale = 1.4 + Math.random() * 0.8;
      jet.kind = 'steam';
    }

    if (phase === 2) {
      const p = this.alloc();
      p.x = origin.x + (Math.random() - 0.5) * 3.0;
      p.y = origin.y + 10.2;
      p.z = origin.z + (Math.random() - 0.5) * 3.0;
      p.vx = (Math.random() - 0.5) * 1.2;
      p.vy = 3.8 + Math.random() * 1.8;
      p.vz = (Math.random() - 0.5) * 1.2;
      p.age = 0;
      p.maxAge = 3.2;
      p.scale = 1.3 + Math.random() * 0.6;
      p.kind = 'steam';
    } else if (phase === 3) {
      const p = this.alloc();
      p.x = origin.x + (Math.random() - 0.5) * 4.5;
      p.y = origin.y + 7.5 + Math.random() * 3.5;
      p.z = origin.z + (Math.random() - 0.5) * 4.5;
      p.vx = (Math.random() - 0.5) * 2.0;
      p.vy = 4.6 + Math.random() * 2.2;
      p.vz = (Math.random() - 0.5) * 2.0;
      p.age = 0;
      p.maxAge = 3.6 + Math.random();
      p.scale = 1.6 + Math.random() * 0.9;
      p.kind = Math.random() < 0.55 ? 'steam' : 'smoke';
    } else if (phase === 4) {
      for (let i = 0; i < 2; i++) {
        const p = this.alloc();
        p.x = origin.x + (Math.random() - 0.5) * 6.0;
        p.y = origin.y + 5.5 + Math.random() * 5.0;
        p.z = origin.z + (Math.random() - 0.5) * 6.0;
        p.vx = (Math.random() - 0.5) * 3.2;
        p.vy = 5.4 + Math.random() * 3.2;
        p.vz = (Math.random() - 0.5) * 3.2;
        p.age = 0;
        p.maxAge = 3.4 + Math.random() * 1.4;
        p.scale = 1.8 + Math.random() * 1.2;
        p.kind = i === 0 ? 'smoke' : Math.random() < 0.4 ? 'fire' : 'spark';
        if (p.kind === 'spark') {
          p.scale = 0.25 + Math.random() * 0.2;
          p.maxAge = 1.1;
          p.vy = 7 + Math.random() * 6;
        }
      }
    }
  }

  public spawnDisasterSmokeAndDust(origin: THREE.Vector3, rebuildStage: RebuildStage) {
    // Persistent post-explosion smoke, glowing slag embers & drifting volumetric dust
    if (rebuildStage === 'structure' || rebuildStage === 'machinery') {
      // During late rebuild, only subtle site dust remains
      if (Math.random() < 0.3) {
        const d = this.alloc();
        d.x = origin.x + (Math.random() - 0.5) * 10;
        d.y = origin.y + 0.8 + Math.random() * 2.0;
        d.z = origin.z + (Math.random() - 0.5) * 10;
        d.vx = (Math.random() - 0.5) * 1.4;
        d.vy = 0.6 + Math.random() * 0.8;
        d.vz = (Math.random() - 0.5) * 1.4;
        d.age = 0;
        d.maxAge = 2.8;
        d.scale = 1.2 + Math.random() * 0.8;
        d.kind = 'dust';
      }
      return;
    }

    const smoke = this.alloc();
    smoke.x = origin.x + (Math.random() - 0.5) * 6.5;
    smoke.y = origin.y + 1.8 + Math.random() * 2.2;
    smoke.z = origin.z + (Math.random() - 0.5) * 6.5;
    smoke.vx = (Math.random() - 0.3) * 1.6;
    smoke.vy = 2.8 + Math.random() * 2.2;
    smoke.vz = (Math.random() - 0.5) * 1.4;
    smoke.age = 0;
    smoke.maxAge = 5.2 + Math.random() * 2.2;
    smoke.scale = 2.0 + Math.random() * 1.5;
    smoke.kind = 'smoke';

    if (Math.random() < 0.65) {
      const dust = this.alloc();
      dust.x = origin.x + (Math.random() - 0.5) * 14.0;
      dust.y = origin.y + 0.5 + Math.random() * 2.0;
      dust.z = origin.z + (Math.random() - 0.5) * 14.0;
      dust.vx = (Math.random() - 0.5) * 2.2;
      dust.vy = 0.35 + Math.random() * 0.55;
      dust.vz = (Math.random() - 0.5) * 2.2;
      dust.age = 0;
      dust.maxAge = 4.5 + Math.random() * 2.0;
      dust.scale = 2.2 + Math.random() * 1.8;
      dust.kind = 'dust';
    }

    if (rebuildStage === 'none' && Math.random() < 0.45) {
      const f = this.alloc();
      f.x = origin.x + (Math.random() - 0.5) * 3.5;
      f.y = origin.y + 1.1;
      f.z = origin.z + (Math.random() - 0.5) * 3.5;
      f.vx = (Math.random() - 0.5) * 1.4;
      f.vy = 2.6 + Math.random() * 2.4;
      f.vz = (Math.random() - 0.5) * 1.4;
      f.age = 0;
      f.maxAge = 1.2 + Math.random() * 0.8;
      f.scale = 1.2 + Math.random() * 0.9;
      f.kind = Math.random() < 0.5 ? 'fire' : 'ember';
      if (f.kind === 'ember') f.scale = 0.25;
    }
  }

  public spawnConstructionSparks(origin: THREE.Vector3, stage: RebuildStage) {
    const p = this.alloc();
    p.x = origin.x + (Math.random() - 0.5) * 8.0;
    p.y = origin.y + (stage === 'structure' ? 4.5 + Math.random() * 5 : 1.5 + Math.random() * 3.5);
    p.z = origin.z + (Math.random() - 0.5) * 8.0;
    p.vx = (Math.random() - 0.5) * 4.5;
    p.vy = 2.0 + Math.random() * 4.0;
    p.vz = (Math.random() - 0.5) * 4.5;
    p.age = 0;
    if (stage === 'demolish' || stage === 'clear_debris') {
      p.kind = 'dust';
      p.maxAge = 2.4 + Math.random() * 1.0;
      p.scale = 1.8 + Math.random() * 1.4;
      p.vy = 0.8 + Math.random() * 1.2;
    } else {
      p.kind = 'spark';
      p.maxAge = 0.75 + Math.random() * 0.45;
      p.scale = 0.22 + Math.random() * 0.16;
    }
  }

  public triggerMeltdownExplosion(origin: THREE.Vector3) {
    // Cinematic AAA explosion:
    // 1. Intense core fireball flash
    for (let i = 0; i < 22; i++) {
      const p = this.alloc();
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 10;
      p.x = origin.x + (Math.random() - 0.5) * 3.5;
      p.y = origin.y + 1.5 + Math.random() * 4.0;
      p.z = origin.z + (Math.random() - 0.5) * 3.5;
      p.vx = Math.cos(ang) * spd * 0.7;
      p.vy = 5 + Math.random() * 12;
      p.vz = Math.sin(ang) * spd * 0.7;
      p.age = 0;
      p.maxAge = 1.5 + Math.random() * 1.1;
      p.scale = 3.2 + Math.random() * 2.8;
      p.kind = 'fire';
    }

    // 2. Massive towering dark smoke mushroom column
    for (let i = 0; i < 30; i++) {
      const p = this.alloc();
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 7;
      p.x = origin.x + (Math.random() - 0.5) * 4.5;
      p.y = origin.y + 2.0 + Math.random() * 6.0;
      p.z = origin.z + (Math.random() - 0.5) * 4.5;
      p.vx = Math.cos(ang) * spd * 0.55;
      p.vy = 7 + Math.random() * 14;
      p.vz = Math.sin(ang) * spd * 0.55;
      p.age = 0;
      p.maxAge = 6.0 + Math.random() * 3.2;
      p.scale = 3.4 + Math.random() * 2.8;
      p.kind = 'smoke';
    }

    // 3. Expanding radial volumetric dust shockwave ring across yard
    for (let i = 0; i < 28; i++) {
      const p = this.alloc();
      const ang = (i / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 9 + Math.random() * 8;
      p.x = origin.x + Math.cos(ang) * 4.2;
      p.y = origin.y + 0.8 + Math.random() * 1.4;
      p.z = origin.z + Math.sin(ang) * 4.2;
      p.vx = Math.cos(ang) * spd;
      p.vy = 0.6 + Math.random() * 2.2;
      p.vz = Math.sin(ang) * spd;
      p.age = 0;
      p.maxAge = 4.2 + Math.random() * 2.2;
      p.scale = 2.6 + Math.random() * 2.2;
      p.kind = 'dust';
    }

    // 4. Ballistic concrete/steel debris chunks & arcs
    for (let i = 0; i < 28; i++) {
      const p = this.alloc();
      const ang = Math.random() * Math.PI * 2;
      const spd = 7 + Math.random() * 15;
      p.x = origin.x + (Math.random() - 0.5) * 4.0;
      p.y = origin.y + 4.0 + Math.random() * 5.0;
      p.z = origin.z + (Math.random() - 0.5) * 4.0;
      p.vx = Math.cos(ang) * spd;
      p.vy = 9 + Math.random() * 15;
      p.vz = Math.sin(ang) * spd;
      p.age = 0;
      p.maxAge = 2.6 + Math.random() * 1.4;
      p.scale = 0.55 + Math.random() * 0.7;
      p.kind = 'debris';
    }

    // 5. Incandescent embers & electrical sparks
    for (let i = 0; i < 24; i++) {
      const p = this.alloc();
      const ang = Math.random() * Math.PI * 2;
      const spd = 8 + Math.random() * 16;
      p.x = origin.x + (Math.random() - 0.5) * 3.0;
      p.y = origin.y + 2.5 + Math.random() * 4.0;
      p.z = origin.z + (Math.random() - 0.5) * 3.0;
      p.vx = Math.cos(ang) * spd;
      p.vy = 8 + Math.random() * 14;
      p.vz = Math.sin(ang) * spd;
      p.age = 0;
      p.maxAge = 1.8 + Math.random() * 1.4;
      p.scale = 0.32 + Math.random() * 0.25;
      p.kind = i % 2 === 0 ? 'ember' : 'spark';
    }
  }

  public update(dt: number, weather: WeatherMode) {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.steamMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const life = p.age / p.maxAge;
      const windDrift = p.kind === 'ember' || p.kind === 'debris' || p.kind === 'spark' ? 0 : 0.65;
      p.x += (p.vx + windDrift) * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vr * dt;
      p.ry += p.vr * 0.7 * dt;

      if (p.kind === 'ember' || p.kind === 'debris' || p.kind === 'spark') {
        p.vy -= 16 * dt;
        if (p.kind === 'debris' && p.y < 0.25) {
          p.y = 0.25;
          p.vy = Math.abs(p.vy) * 0.28;
          p.vx *= 0.65;
          p.vz *= 0.65;
        }
      } else if (p.kind === 'dust') {
        p.vx *= Math.max(0.4, 1 - dt * 0.65);
        p.vz *= Math.max(0.4, 1 - dt * 0.65);
        p.vy *= Math.max(0.5, 1 - dt * 0.3);
      } else {
        p.vy *= Math.max(0.6, 1 - dt * 0.14);
      }

      const envelope =
        p.kind === 'fire'
          ? (1 - life) * (0.9 + life * 1.8)
          : p.kind === 'ember' || p.kind === 'spark'
            ? 1 - life * 0.7
            : p.kind === 'debris'
              ? 1 - Math.max(0, (life - 0.75) / 0.25)
              : p.kind === 'dust'
                ? (0.75 + life * 2.1) * Math.sin(Math.min(1, life * 1.05) * Math.PI)
                : (0.65 + life * 2.3) * Math.sin(Math.min(1, life * 1.15) * Math.PI);
      const s = p.scale * envelope;

      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rx, p.ry, 0);
      if (p.kind === 'debris') {
        _dummy.scale.set(Math.max(0.05, s * 1.3), Math.max(0.05, s * 0.75), Math.max(0.05, s));
      } else {
        _dummy.scale.setScalar(Math.max(0.01, s));
      }
      _dummy.updateMatrix();
      this.steamMesh.setMatrixAt(i, _dummy.matrix);

      if (p.kind === 'fire') {
        _color.setRGB(1.0, Math.max(0.15, 0.78 - life * 0.65), 0.08);
      } else if (p.kind === 'ember') {
        _color.setRGB(1.0, 0.45, 0.08);
      } else if (p.kind === 'spark') {
        _color.setRGB(0.85, 0.94, 1.0);
      } else if (p.kind === 'debris') {
        _color.setRGB(0.24, 0.25, 0.27);
      } else if (p.kind === 'dust') {
        _color.setRGB(0.42 - life * 0.12, 0.39 - life * 0.11, 0.35 - life * 0.1);
      } else if (p.kind === 'smoke') {
        _color.setRGB(0.1 + life * 0.12, 0.09 + life * 0.09, 0.09 + life * 0.09);
      } else {
        _color.setRGB(0.92, 0.95, 0.98);
      }
      this.steamMesh.setColorAt(i, _color);
    }
    this.steamMesh.instanceMatrix.needsUpdate = true;
    if (this.steamMesh.instanceColor) this.steamMesh.instanceColor.needsUpdate = true;

    if (weather === 'rain' || weather === 'snow') {
      this.weatherMesh.visible = true;
      const isSnow = weather === 'snow';
      const fallSpeed = isSnow ? 5.5 : 32.0;
      const mat = this.weatherMesh.material as THREE.MeshBasicMaterial;
      mat.color.setHex(isSnow ? 0xf8fafc : 0x93c5fd);
      mat.opacity = isSnow ? 0.78 : 0.45;

      for (let i = 0; i < this.maxWeather; i++) {
        const idx = i * 3;
        this.weatherPositions[idx + 1] -= fallSpeed * this.weatherSpeeds[i] * dt;
        if (isSnow) {
          this.weatherPositions[idx] += Math.sin(this.weatherPositions[idx + 1] * 0.4 + i) * 1.8 * dt;
        }
        if (this.weatherPositions[idx + 1] < 0) {
          this.weatherPositions[idx + 1] = 44;
        }
        _dummy.position.set(
          this.weatherPositions[idx],
          this.weatherPositions[idx + 1],
          this.weatherPositions[idx + 2]
        );
        _dummy.rotation.set(0, 0, isSnow ? 0.4 : 0.06);
        _dummy.scale.set(isSnow ? 2.2 : 0.7, isSnow ? 0.22 : 1.0, isSnow ? 2.2 : 0.7);
        _dummy.updateMatrix();
        this.weatherMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.weatherMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.weatherMesh.visible = false;
    }
  }

  public dispose() {
    this.steamMesh.geometry.dispose();
    (this.steamMesh.material as THREE.Material).dispose();
    this.weatherMesh.geometry.dispose();
    (this.weatherMesh.material as THREE.Material).dispose();
  }
}
