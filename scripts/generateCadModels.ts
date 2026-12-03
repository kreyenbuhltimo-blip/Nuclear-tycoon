/**
 * Generates a complete set of crisp LOW-POLY, manifold binary STL CAD assets in /public/models/
 * authored in standard CAD Z-up millimeter coordinates (matching Printables low-poly STLs).
 * Covers EVERY object category in the Nuclear Power Plant.
 */
import fs from 'node:fs';
import path from 'node:path';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

class LowPolyStlBuilder {
  private tris: [Vec3, Vec3, Vec3][] = [];

  addTri(a: Vec3, b: Vec3, c: Vec3) {
    this.tris.push([a, b, c]);
  }

  addQuad(a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
    this.addTri(a, b, c);
    this.addTri(a, c, d);
  }

  addBox(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number) {
    const x0 = cx - sx / 2;
    const x1 = cx + sx / 2;
    const y0 = cy - sy / 2;
    const y1 = cy + sy / 2;
    const z0 = cz - sz / 2;
    const z1 = cz + sz / 2;
    this.addQuad({ x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x0, y: y0, z: z0 });
    this.addQuad({ x: x0, y: y0, z: z1 }, { x: x1, y: y0, z: z1 }, { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 });
    this.addQuad({ x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 }, { x: x1, y: y0, z: z1 }, { x: x0, y: y0, z: z1 });
    this.addQuad({ x: x1, y: y1, z: z0 }, { x: x0, y: y1, z: z0 }, { x: x0, y: y1, z: z1 }, { x: x1, y: y1, z: z1 });
    this.addQuad({ x: x0, y: y1, z: z0 }, { x: x0, y: y0, z: z0 }, { x: x0, y: y0, z: z1 }, { x: x0, y: y1, z: z1 });
    this.addQuad({ x: x1, y: y0, z: z0 }, { x: x1, y: y1, z: z0 }, { x: x1, y: y1, z: z1 }, { x: x1, y: y0, z: z1 });
  }

  addCylinderZ(
    cx: number,
    cy: number,
    z0: number,
    z1: number,
    r0: number,
    r1: number,
    segs = 8,
    capBottom = true,
    capTop = true
  ) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p00 = { x: cx + Math.cos(a0) * r0, y: cy + Math.sin(a0) * r0, z: z0 };
      const p10 = { x: cx + Math.cos(a1) * r0, y: cy + Math.sin(a1) * r0, z: z0 };
      const p11 = { x: cx + Math.cos(a1) * r1, y: cy + Math.sin(a1) * r1, z: z1 };
      const p01 = { x: cx + Math.cos(a0) * r1, y: cy + Math.sin(a0) * r1, z: z1 };
      this.addQuad(p00, p10, p11, p01);
      if (capBottom && r0 > 0.001) {
        this.addTri({ x: cx, y: cy, z: z0 }, p10, p00);
      }
      if (capTop && r1 > 0.001) {
        this.addTri({ x: cx, y: cy, z: z1 }, p01, p11);
      }
    }
  }

  addCylinderX(x0: number, x1: number, cy: number, cz: number, r0: number, r1: number, segs = 8) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p00 = { x: x0, y: cy + Math.cos(a0) * r0, z: cz + Math.sin(a0) * r0 };
      const p10 = { x: x0, y: cy + Math.cos(a1) * r0, z: cz + Math.sin(a1) * r0 };
      const p11 = { x: x1, y: cy + Math.cos(a1) * r1, z: cz + Math.sin(a1) * r1 };
      const p01 = { x: x1, y: cy + Math.cos(a0) * r1, z: cz + Math.sin(a0) * r1 };
      this.addQuad(p00, p01, p11, p10);
      if (r0 > 0.001) this.addTri({ x: x0, y: cy, z: cz }, p00, p10);
      if (r1 > 0.001) this.addTri({ x: x1, y: cy, z: cz }, p11, p01);
    }
  }

  addCylinderY(cx: number, y0: number, y1: number, cz: number, r0: number, r1: number, segs = 8) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p00 = { x: cx + Math.cos(a0) * r0, y: y0, z: cz + Math.sin(a0) * r0 };
      const p10 = { x: cx + Math.cos(a1) * r0, y: y0, z: cz + Math.sin(a1) * r0 };
      const p11 = { x: cx + Math.cos(a1) * r1, y: y1, z: cz + Math.sin(a1) * r1 };
      const p01 = { x: cx + Math.cos(a0) * r1, y: y1, z: cz + Math.sin(a0) * r1 };
      this.addQuad(p00, p01, p11, p10);
      if (r0 > 0.001) this.addTri({ x: cx, y: y0, z: cz }, p00, p10);
      if (r1 > 0.001) this.addTri({ x: cx, y: y1, z: cz }, p11, p01);
    }
  }

  addConeZ(cx: number, cy: number, z0: number, z1: number, r: number, segs = 7) {
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = { x: cx + Math.cos(a0) * r, y: cy + Math.sin(a0) * r, z: z0 };
      const p1 = { x: cx + Math.cos(a1) * r, y: cy + Math.sin(a1) * r, z: z0 };
      const tip = { x: cx, y: cy, z: z1 };
      this.addTri(p0, p1, tip);
      this.addTri({ x: cx, y: cy, z: z0 }, p1, p0);
    }
  }

  addStrut(a: Vec3, b: Vec3, radius: number, segs = 4) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.001) return;
    const dir = { x: dx / len, y: dy / len, z: dz / len };
    const up = Math.abs(dir.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
    const ux = up.y * dir.z - up.z * dir.y;
    const uy = up.z * dir.x - up.x * dir.z;
    const uz = up.x * dir.y - up.y * dir.x;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    const u = { x: ux / uLen, y: uy / uLen, z: uz / uLen };
    const v = {
      x: dir.y * u.z - dir.z * u.y,
      y: dir.z * u.x - dir.x * u.z,
      z: dir.x * u.y - dir.y * u.x,
    };

    for (let i = 0; i < segs; i++) {
      const ang0 = (i / segs) * Math.PI * 2;
      const ang1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(ang0) * radius;
      const s0 = Math.sin(ang0) * radius;
      const c1 = Math.cos(ang1) * radius;
      const s1 = Math.sin(ang1) * radius;
      const p00 = { x: a.x + u.x * c0 + v.x * s0, y: a.y + u.y * c0 + v.y * s0, z: a.z + u.z * c0 + v.z * s0 };
      const p10 = { x: a.x + u.x * c1 + v.x * s1, y: a.y + u.y * c1 + v.y * s1, z: a.z + u.z * c1 + v.z * s1 };
      const p11 = { x: b.x + u.x * c1 + v.x * s1, y: b.y + u.y * c1 + v.y * s1, z: b.z + u.z * c1 + v.z * s1 };
      const p01 = { x: b.x + u.x * c0 + v.x * s0, y: b.y + u.y * c0 + v.y * s0, z: b.z + u.z * c0 + v.z * s0 };
      this.addQuad(p00, p10, p11, p01);
    }
  }

  addThickLatheZ(rings: { rOut: number; rIn: number; z: number }[], segs = 12) {
    for (let k = 0; k < rings.length - 1; k++) {
      const cur = rings[k];
      const nxt = rings[k + 1];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const o00 = { x: Math.cos(a0) * cur.rOut, y: Math.sin(a0) * cur.rOut, z: cur.z };
        const o10 = { x: Math.cos(a1) * cur.rOut, y: Math.sin(a1) * cur.rOut, z: cur.z };
        const o11 = { x: Math.cos(a1) * nxt.rOut, y: Math.sin(a1) * nxt.rOut, z: nxt.z };
        const o01 = { x: Math.cos(a0) * nxt.rOut, y: Math.sin(a0) * nxt.rOut, z: nxt.z };
        this.addQuad(o00, o10, o11, o01);

        const i00 = { x: Math.cos(a0) * cur.rIn, y: Math.sin(a0) * cur.rIn, z: cur.z };
        const i10 = { x: Math.cos(a1) * cur.rIn, y: Math.sin(a1) * cur.rIn, z: cur.z };
        const i11 = { x: Math.cos(a1) * nxt.rIn, y: Math.sin(a1) * nxt.rIn, z: nxt.z };
        const i01 = { x: Math.cos(a0) * nxt.rIn, y: Math.sin(a0) * nxt.rIn, z: nxt.z };
        this.addQuad(i10, i00, i01, i11);

        if (k === 0) this.addQuad(i00, i10, o10, o00);
        if (k === rings.length - 2) this.addQuad(o01, o11, i11, i01);
      }
    }
  }

  toBinaryBuffer(headerLabel: string): Buffer {
    const count = this.tris.length;
    const buf = Buffer.alloc(84 + count * 50);
    buf.write(headerLabel.slice(0, 78), 0, 'ascii');
    buf.writeUInt32LE(count, 80);

    let offset = 84;
    for (const [a, b, c] of this.tris) {
      const ux = b.x - a.x;
      const uy = b.y - a.y;
      const uz = b.z - a.z;
      const vx = c.x - a.x;
      const vy = c.y - a.y;
      const vz = c.z - a.z;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      buf.writeFloatLE(nx, offset);
      buf.writeFloatLE(ny, offset + 4);
      buf.writeFloatLE(nz, offset + 8);
      buf.writeFloatLE(a.x, offset + 12);
      buf.writeFloatLE(a.y, offset + 16);
      buf.writeFloatLE(a.z, offset + 20);
      buf.writeFloatLE(b.x, offset + 24);
      buf.writeFloatLE(b.y, offset + 28);
      buf.writeFloatLE(b.z, offset + 32);
      buf.writeFloatLE(c.x, offset + 36);
      buf.writeFloatLE(c.y, offset + 40);
      buf.writeFloatLE(c.z, offset + 44);
      buf.writeUInt16LE(0, offset + 48);
      offset += 50;
    }
    return buf;
  }

  get triangleCount() {
    return this.tris.length;
  }
}

// 1. Low-Poly Hyperbolic Cooling Tower (14-sided faceted shell + 14 V-struts + basin)
function buildCoolingTowerLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addThickLatheZ(
    [
      { rOut: 78, rIn: 71, z: 0 },
      { rOut: 78, rIn: 71, z: 12 },
    ],
    14
  );
  stl.addCylinderZ(0, 0, 0, 5, 72, 72, 14);
  for (let i = 0; i < 14; i++) {
    const aBase = (i / 14) * Math.PI * 2;
    const aLeft = ((i - 0.5) / 14) * Math.PI * 2;
    const aRight = ((i + 0.5) / 14) * Math.PI * 2;
    const pBot = { x: Math.cos(aBase) * 72, y: Math.sin(aBase) * 72, z: 10 };
    const pTopL = { x: Math.cos(aLeft) * 61, y: Math.sin(aLeft) * 61, z: 34 };
    const pTopR = { x: Math.cos(aRight) * 61, y: Math.sin(aRight) * 61, z: 34 };
    stl.addStrut(pBot, pTopL, 2.4, 4);
    stl.addStrut(pBot, pTopR, 2.4, 4);
  }
  const rings: { rOut: number; rIn: number; z: number }[] = [];
  for (let s = 0; s <= 7; s++) {
    const t = s / 7;
    const z = 32 + t * 184;
    const r = 39 + Math.pow((t - 0.72) * 2.25, 2) * 13 + (1 - t) * 9;
    rings.push({ rOut: r, rIn: r - 3.6, z });
  }
  stl.addThickLatheZ(rings, 14);
  const topR = rings[rings.length - 1].rOut;
  stl.addThickLatheZ(
    [
      { rOut: topR + 3.5, rIn: topR - 4.0, z: 214 },
      { rOut: topR + 3.5, rIn: topR - 4.0, z: 220 },
    ],
    14
  );
  return stl;
}

// 2. Low-Poly PWR Pressure Vessel (Showcase / Diorama)
function buildPwrPressureVesselLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addCylinderZ(0, 0, 0, 14, 50, 46, 10);
  stl.addCylinderZ(0, 0, 14, 48, 36, 38, 10);
  stl.addCylinderZ(0, 0, 48, 138, 38, 38, 10);
  for (let n = 0; n < 4; n++) {
    const a = (n / 4) * Math.PI * 2 + Math.PI * 0.25;
    stl.addStrut(
      { x: Math.cos(a) * 34, y: Math.sin(a) * 34, z: 108 },
      { x: Math.cos(a) * 68, y: Math.sin(a) * 68, z: 108 },
      9,
      6
    );
  }
  stl.addCylinderZ(0, 0, 136, 150, 47, 47, 12);
  stl.addCylinderZ(0, 0, 150, 174, 39, 18, 10);
  for (let c = 0; c < 8; c++) {
    const a = (c / 8) * Math.PI * 2;
    stl.addCylinderZ(Math.cos(a) * 18, Math.sin(a) * 18, 166, 212, 2.8, 2.8, 6);
  }
  return stl;
}

// 3. Low-Poly PWR Reactor Core + Twin Steam Generators (Reactor Hall Hero)
function buildReactorPwrLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  // Shield pit ring
  stl.addCylinderZ(0, 0, 0, 22, 72, 76, 12);
  // Central RPV + flange + head + 8 CRDMs
  stl.addCylinderZ(0, 0, 22, 92, 30, 30, 10);
  stl.addCylinderZ(0, 0, 90, 100, 36, 36, 10);
  stl.addCylinderZ(0, 0, 100, 118, 30, 14, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    stl.addCylinderZ(Math.cos(a) * 14, Math.sin(a) * 14, 112, 146, 2.2, 2.2, 5);
  }
  // Twin vertical Steam Generators + hot legs
  for (const sx of [-56, 56]) {
    stl.addCylinderZ(sx, 0, 12, 116, 19, 17, 10);
    stl.addCylinderZ(sx, 0, 116, 132, 17, 6, 10);
    stl.addCylinderX(sx < 0 ? sx + 16 : 26, sx < 0 ? -26 : sx - 16, 0, 60, 7, 7, 6);
  }
  return stl;
}

// 4. Low-Poly BWR Reactor Core (Torus Suppression Chamber + Direct Vessel + Steam Pipes)
function buildReactorBwrLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  // Octagonal low-poly suppression torus ring
  const torusSegs = 12;
  for (let i = 0; i < torusSegs; i++) {
    const a0 = (i / torusSegs) * Math.PI * 2;
    const a1 = ((i + 1) / torusSegs) * Math.PI * 2;
    stl.addStrut(
      { x: Math.cos(a0) * 58, y: Math.sin(a0) * 58, z: 14 },
      { x: Math.cos(a1) * 58, y: Math.sin(a1) * 58, z: 14 },
      13,
      6
    );
  }
  // Tall BWR direct-cycle vessel + refueling collar
  stl.addCylinderZ(0, 0, 12, 128, 28, 28, 10);
  stl.addCylinderZ(0, 0, 128, 144, 28, 14, 10);
  stl.addCylinderZ(0, 0, 108, 122, 46, 46, 12);
  stl.addCylinderX(-46, 46, 0, 102, 7, 7, 6);
  return stl;
}

// 5. Low-Poly PHWR / CANDU Core (Horizontal Calandria + Fueling Machines)
function buildReactorPhwrLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addBox(-36, 0, 22, 18, 72, 44);
  stl.addBox(36, 0, 22, 18, 72, 44);
  stl.addCylinderX(-44, 44, 0, 68, 44, 44, 12);
  // Honeycomb end-fitting array + fueling machine heads
  for (const fx of [-48, 48]) {
    for (let ry = -22; ry <= 22; ry += 14) {
      for (let rz = -22; rz <= 22; rz += 14) {
        if (ry * ry + rz * rz <= 650) {
          stl.addCylinderX(fx - 4, fx + 4, ry, 68 + rz, 2.5, 2.5, 5);
        }
      }
    }
    const fmX = fx < 0 ? fx - 18 : fx + 18;
    stl.addCylinderX(fmX - 14, fmX + 14, 0, 68, 10, 10, 8);
  }
  return stl;
}

// 6. Low-Poly RBMK Core (Elena Shield Cap + Channel Matrix + RZM Crane + Twin Steam Drums)
function buildReactorRbmkLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addCylinderZ(0, 0, 0, 26, 68, 70, 12);
  for (let gx = -3; gx <= 3; gx++) {
    for (let gy = -3; gy <= 3; gy++) {
      stl.addBox(gx * 12, gy * 12, 29, 6, 6, 6);
    }
  }
  // Towering RZM Refueling Machine
  stl.addCylinderZ(12, 0, 32, 148, 13, 15, 8);
  stl.addBox(12, 0, 138, 36, 20, 14);
  // Twin Steam Drum Separator Bunkers
  for (const sx of [-76, 76]) {
    stl.addCylinderY(sx, -50, 50, 74, 16, 16, 8);
    stl.addBox(sx, 0, 30, 26, 88, 60);
  }
  return stl;
}

// 7. Low-Poly VVER Core (Hexagonal RPV + 4 Radial Horizontal Steam Generators)
function buildReactorVverLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addCylinderZ(0, 0, 0, 18, 46, 48, 6);
  stl.addCylinderZ(0, 0, 18, 118, 28, 28, 6);
  stl.addCylinderZ(0, 0, 118, 134, 34, 34, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const pIn = { x: Math.cos(a) * 32, y: Math.sin(a) * 32, z: 54 };
    const pOut = { x: Math.cos(a) * 76, y: Math.sin(a) * 76, z: 54 };
    stl.addStrut(pIn, pOut, 14, 8);
    stl.addBox(Math.cos(a) * 56, Math.sin(a) * 56, 22, 18, 18, 44);
  }
  return stl;
}

// 8. Low-Poly AGR Core (Octagonal Prestressed Concrete Vessel + Tendon Rings + CO2 Charge Machine)
function buildReactorAgrLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addCylinderZ(0, 0, 0, 96, 54, 52, 8);
  for (const tz of [26, 52, 78]) {
    stl.addThickLatheZ(
      [
        { rOut: 57, rIn: 51, z: tz },
        { rOut: 57, rIn: 51, z: tz + 5 },
      ],
      8
    );
  }
  stl.addCylinderZ(0, 0, 96, 164, 15, 19, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    stl.addStrut(
      { x: Math.cos(a) * 48, y: Math.sin(a) * 48, z: 38 },
      { x: Math.cos(a) * 74, y: Math.sin(a) * 74, z: 38 },
      11,
      6
    );
  }
  return stl;
}

// 9. Low-Poly Hexagonal Fuel Assembly
function buildHexFuelAssemblyLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addCylinderZ(0, 0, 0, 14, 18, 38, 6);
  stl.addCylinderZ(0, 0, 14, 24, 42, 42, 6);
  const rodCoords: [number, number][] = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    rodCoords.push([Math.cos(a) * 16, Math.sin(a) * 16]);
    rodCoords.push([Math.cos(a) * 31, Math.sin(a) * 31]);
  }
  for (const [rx, ry] of rodCoords) {
    stl.addCylinderZ(rx, ry, 24, 206, 4.2, 4.2, 6);
  }
  for (const gz of [68, 120, 172]) {
    stl.addThickLatheZ(
      [
        { rOut: 41, rIn: 36, z: gz },
        { rOut: 41, rIn: 36, z: gz + 7 },
      ],
      6
    );
  }
  stl.addCylinderZ(0, 0, 206, 224, 42, 28, 6);
  stl.addCylinderZ(0, 0, 224, 236, 14, 10, 6);
  return stl;
}

// 10. Low-Poly Axial Steam Turbine
function buildSteamTurbineLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addBox(0, 0, 8, 210, 84, 16);
  for (const px of [-92, 0, 92]) {
    stl.addBox(px, 0, 30, 16, 48, 32);
  }
  stl.addCylinderX(-104, 104, 0, 48, 9, 9, 8);
  const stages = [
    { x: -70, r: 24, w: 9 },
    { x: -44, r: 31, w: 10 },
    { x: -18, r: 38, w: 11 },
    { x: 34, r: 46, w: 13 },
    { x: 68, r: 52, w: 14 },
  ];
  for (const st of stages) {
    stl.addCylinderX(st.x - st.w / 2, st.x + st.w / 2, 0, 48, st.r, st.r, 10);
    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * Math.PI * 2;
      stl.addStrut(
        { x: st.x, y: Math.cos(a) * (st.r - 2), z: 48 + Math.sin(a) * (st.r - 2) },
        { x: st.x, y: Math.cos(a) * (st.r + 7), z: 48 + Math.sin(a) * (st.r + 7) },
        2.5,
        4
      );
    }
  }
  stl.addCylinderZ(-66, 0, 60, 94, 13, 13, 8);
  return stl;
}

// 11. Low-Poly Synchronous Generator Unit
function buildGeneratorUnitLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addBox(0, 0, 10, 150, 74, 20);
  stl.addCylinderX(-60, 45, 0, 52, 34, 34, 10);
  for (let rib = -44; rib <= 32; rib += 19) {
    stl.addCylinderX(rib - 3, rib + 3, 0, 52, 38, 38, 10);
  }
  stl.addBox(64, 0, 44, 32, 42, 48);
  stl.addBox(-10, 0, 92, 44, 42, 16);
  return stl;
}

// 12. Low-Poly 400kV Step-Up Transformer
function buildHvTransformerLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addBox(0, -42, 6, 124, 14, 12);
  stl.addBox(0, 42, 6, 124, 14, 12);
  stl.addBox(0, 0, 52, 106, 72, 82);
  stl.addBox(0, 0, 95, 112, 78, 6);
  for (const sy of [-50, 50]) {
    for (let f = -3; f <= 3; f++) {
      stl.addBox(f * 14, sy, 52, 5, 22, 66);
    }
  }
  stl.addCylinderX(-40, 40, -22, 120, 13, 13, 8);
  for (const bx of [-32, 0, 32]) {
    stl.addCylinderZ(bx, 18, 98, 150, 7, 4, 8);
    stl.addCylinderZ(bx, 18, 120, 126, 10, 10, 8);
    stl.addCylinderZ(bx, 18, 134, 140, 9, 9, 8);
  }
  return stl;
}

// 13. Low-Poly Centrifugal Coolant Pump
function buildCentrifugalPumpLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addBox(0, 0, 6, 110, 110, 12);
  stl.addCylinderZ(0, 0, 12, 72, 42, 36, 10);
  stl.addCylinderX(-68, 68, 0, 48, 16, 16, 8);
  stl.addCylinderZ(0, 0, 72, 100, 22, 26, 8);
  stl.addCylinderZ(0, 0, 100, 174, 33, 33, 10);
  stl.addCylinderZ(0, 0, 174, 192, 42, 42, 10);
  return stl;
}

// 14. Low-Poly High-Voltage Lattice Grid Pylon
function buildGridPylonLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  // Tapered 4-leg lattice tower
  const legs: [number, number][] = [
    [-22, -22],
    [22, -22],
    [22, 22],
    [-22, 22],
  ];
  for (const [lx, ly] of legs) {
    stl.addStrut({ x: lx, y: ly, z: 0 }, { x: lx * 0.25, y: ly * 0.25, z: 220 }, 3.2, 4);
  }
  // Cross-bracing tiers
  const tiers = [
    { z0: 0, s0: 22, z1: 70, s1: 16 },
    { z0: 70, s0: 16, z1: 140, s1: 11 },
    { z0: 140, s0: 11, z1: 205, s1: 6.5 },
  ];
  for (const t of tiers) {
    for (let i = 0; i < 4; i++) {
      const a = legs[i];
      const b = legs[(i + 1) % 4];
      const p0 = { x: (a[0] / 22) * t.s0, y: (a[1] / 22) * t.s0, z: t.z0 };
      const p1 = { x: (b[0] / 22) * t.s1, y: (b[1] / 22) * t.s1, z: t.z1 };
      const p2 = { x: (b[0] / 22) * t.s0, y: (b[1] / 22) * t.s0, z: t.z0 };
      const p3 = { x: (a[0] / 22) * t.s1, y: (a[1] / 22) * t.s1, z: t.z1 };
      stl.addStrut(p0, p1, 1.8, 4);
      stl.addStrut(p2, p3, 1.8, 4);
    }
  }
  // Upper & lower crossarms + insulator drops
  stl.addBox(0, 0, 154, 16, 118, 7);
  stl.addBox(0, 0, 198, 14, 92, 7);
  for (const iy of [-54, 54]) stl.addCylinderZ(0, iy, 138, 152, 3, 3, 6);
  for (const iy of [-42, 42]) stl.addCylinderZ(0, iy, 182, 196, 3, 3, 6);
  return stl;
}

// 15. Low-Poly 3-Tier Pine Tree
function buildPineTreeLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  stl.addCylinderZ(0, 0, 0, 48, 8, 6, 6);
  stl.addConeZ(0, 0, 38, 108, 44, 7);
  stl.addConeZ(0, 0, 82, 146, 34, 7);
  stl.addConeZ(0, 0, 122, 182, 22, 7);
  return stl;
}

// 16. Low-Poly Industrial Plant Service Truck
function buildServiceTruckLowPoly(): LowPolyStlBuilder {
  const stl = new LowPolyStlBuilder();
  // Chassis & cargo utility bed
  stl.addBox(0, 0, 22, 150, 68, 18);
  stl.addBox(-24, 0, 48, 92, 66, 38);
  // Cab + sloped windshield
  stl.addBox(42, 0, 46, 46, 62, 34);
  stl.addBox(36, 0, 66, 32, 56, 12);
  // Roof hazard lightbar
  stl.addBox(40, 0, 76, 8, 28, 6);
  // 4 faceted low-poly wheels
  for (const wx of [-46, 42]) {
    for (const wy of [-34, 34]) {
      stl.addCylinderY(wx, wy - 6, wy + 6, 15, 15, 15, 8);
    }
  }
  return stl;
}

const outDir = path.resolve('public/models');
fs.mkdirSync(outDir, { recursive: true });

const jobs: [string, () => LowPolyStlBuilder][] = [
  ['cooling_tower_hyperbolic.stl', buildCoolingTowerLowPoly],
  ['pwr_pressure_vessel.stl', buildPwrPressureVesselLowPoly],
  ['hex_fuel_assembly.stl', buildHexFuelAssemblyLowPoly],
  ['axial_steam_turbine.stl', buildSteamTurbineLowPoly],
  ['generator_unit.stl', buildGeneratorUnitLowPoly],
  ['hv_stepup_transformer.stl', buildHvTransformerLowPoly],
  ['centrifugal_coolant_pump.stl', buildCentrifugalPumpLowPoly],
  ['grid_pylon_lowpoly.stl', buildGridPylonLowPoly],
  ['pine_tree_lowpoly.stl', buildPineTreeLowPoly],
  ['service_truck_lowpoly.stl', buildServiceTruckLowPoly],
  ['reactor_pwr.stl', buildReactorPwrLowPoly],
  ['reactor_bwr.stl', buildReactorBwrLowPoly],
  ['reactor_phwr.stl', buildReactorPhwrLowPoly],
  ['reactor_rbmk.stl', buildReactorRbmkLowPoly],
  ['reactor_vver.stl', buildReactorVverLowPoly],
  ['reactor_agr.stl', buildReactorAgrLowPoly],
];

for (const [filename, buildFn] of jobs) {
  const stl = buildFn();
  const buf = stl.toBinaryBuffer(`NuclearReactorTycoon LowPoly - ${filename}`);
  fs.writeFileSync(path.join(outDir, filename), buf);
  console.log(`Generated ${filename}: ${stl.triangleCount} triangles (${buf.byteLength} bytes)`);
}
