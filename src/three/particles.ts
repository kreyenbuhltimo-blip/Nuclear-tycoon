import * as THREE from 'three';
import type { WeatherMode } from '../sim/types';

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface ParticleItem {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  kind: 'steam' | 'smoke' | 'fire' | 'ember';
}

export class PooledParticleSystem {
  public readonly steamMesh: THREE.InstancedMesh;
  public readonly weatherMesh: THREE.InstancedMesh;

  private particles: ParticleItem[] = [];
  private readonly maxParticles = 260;
  private cursor = 0;

  private readonly maxWeather = 420;
  private weatherPositions: Float32Array;
  private weatherSpeeds: Float32Array;

  constructor(scene: THREE.Scene) {
    const puffGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const puffMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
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

  public prewarmTowerSteam(origin: THREE.Vector3, count = 20) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxParticles;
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
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxParticles;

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

    if (isSmoke && Math.random() < 0.45) {
      const f = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxParticles;
      f.x = origin.x + (Math.random() - 0.5) * 2.5;
      f.y = origin.y - 1.5;
      f.z = origin.z + (Math.random() - 0.5) * 2.5;
      f.vx = (Math.random() - 0.5) * 1.6;
      f.vy = 3.2 + Math.random() * 2.5;
      f.vz = (Math.random() - 0.5) * 1.6;
      f.age = 0;
      f.maxAge = 1.4 + Math.random() * 0.8;
      f.scale = 1.5 + Math.random() * 1.2;
      f.kind = 'fire';
    }
  }

  public triggerMeltdownExplosion(origin: THREE.Vector3) {
    // Dramatic fireball, shock-smoke mushroom & glowing embers
    for (let i = 0; i < 42; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % this.maxParticles;
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      p.x = origin.x + (Math.random() - 0.5) * 2.5;
      p.y = origin.y + Math.random() * 2.0;
      p.z = origin.z + (Math.random() - 0.5) * 2.5;
      p.vx = Math.cos(ang) * spd * 0.6;
      p.vy = 6 + Math.random() * 16;
      p.vz = Math.sin(ang) * spd * 0.6;
      p.age = 0;
      if (i < 16) {
        p.kind = 'fire';
        p.maxAge = 1.6 + Math.random() * 1.1;
        p.scale = 2.6 + Math.random() * 2.5;
      } else if (i < 30) {
        p.kind = 'ember';
        p.maxAge = 2.2 + Math.random() * 1.4;
        p.scale = 0.45 + Math.random() * 0.4;
        p.vx *= 1.5;
        p.vz *= 1.5;
      } else {
        p.kind = 'smoke';
        p.maxAge = 5.0 + Math.random() * 2.5;
        p.scale = 3.2 + Math.random() * 2.2;
      }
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
      p.x += (p.vx + (p.kind === 'ember' ? 0 : 0.7)) * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'ember') {
        p.vy -= 14 * dt; // ballistic gravity on embers
      } else {
        p.vy *= Math.max(0.6, 1 - dt * 0.14);
      }

      const envelope =
        p.kind === 'fire'
          ? (1 - life) * (0.8 + life * 1.6)
          : p.kind === 'ember'
          ? 1 - life * 0.6
          : (0.65 + life * 2.3) * Math.sin(Math.min(1, life * 1.15) * Math.PI);
      const s = p.scale * envelope;

      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(life * 0.9, life * 1.2, 0);
      _dummy.scale.setScalar(Math.max(0.01, s));
      _dummy.updateMatrix();
      this.steamMesh.setMatrixAt(i, _dummy.matrix);

      if (p.kind === 'fire') {
        _color.setRGB(1.0, Math.max(0.15, 0.72 - life * 0.6), 0.06);
      } else if (p.kind === 'ember') {
        _color.setRGB(1.0, 0.45, 0.08);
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
