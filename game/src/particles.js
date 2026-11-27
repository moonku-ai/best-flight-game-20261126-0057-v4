// GPU Points particle pool: falling snow around the plane, wingtip contrails,
// event bursts (gate, drop, landing dust, rescue) and a blizzard mode.
// Positions live in world space; snow respawns inside a box that follows the plane.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';

const MAX = 2600;

export function createParticles() {
  const rng = mulberry32(4242);
  const positions = new Float32Array(MAX * 3);
  const colors = new Float32Array(MAX * 3);
  const sizes = new Float32Array(MAX);
  const vel = new Float32Array(MAX * 3);
  const life = new Float32Array(MAX);
  const maxLife = new Float32Array(MAX);
  const kind = new Uint8Array(MAX); // 0 snow, 1 contrail, 2 burst
  for (let i = 0; i < MAX; i++) {
    positions[i * 3] = (rng() - 0.5) * 400;
    positions[i * 3 + 1] = rng() * 160;
    positions[i * 3 + 2] = (rng() - 0.5) * 400;
    vel[i * 3 + 1] = -(2 + rng() * 3);
    life[i] = 1; maxLife[i] = 1; kind[i] = 0;
    colors[i * 3] = 0.85; colors[i * 3 + 1] = 0.9; colors[i * 3 + 2] = 0.98;
    sizes[i] = 1.5 + rng() * 2.5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float size;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * (140.0 / max(1.0, -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vColor, smoothstep(0.5, 0.1, d) * 0.85);
      }`,
    vertexColors: true,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;

  let cursor = 600; // first 600 slots are ambient snow
  let snowCount = 600;
  let blizzard = false;

  function spawn(x, y, z, vx, vy, vz, r, g, b, size, ttl, k) {
    const i = cursor;
    cursor = (cursor + 1) % MAX;
    if (cursor < snowCount) cursor = snowCount;
    positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    sizes[i] = size; life[i] = ttl; maxLife[i] = ttl; kind[i] = k;
  }

  return {
    points,
    setBlizzard(on) { blizzard = on; snowCount = on ? 1400 : 600; },
    burst(x, y, z, r, g, b, n, speed) {
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2;
        const e = (rng() - 0.5) * Math.PI;
        const s = speed * (0.4 + rng() * 0.8);
        spawn(x, y, z,
          Math.cos(a) * Math.cos(e) * s, Math.abs(Math.sin(e)) * s * 0.8 + 2, Math.sin(a) * Math.cos(e) * s,
          r, g, b, 3 + rng() * 4, 0.8 + rng() * 0.7, 2);
      }
    },
    contrail(x, y, z) {
      spawn(x, y, z, (rng() - 0.5) * 2, (rng() - 0.5) * 1, (rng() - 0.5) * 2,
        0.75, 0.82, 0.92, 2.5 + rng() * 2, 1.4, 1);
    },
    update(dt, planePos, simTime) {
      // ambient snow: fall, sway, wrap around the plane
      const range = blizzard ? 260 : 200;
      for (let i = 0; i < snowCount; i++) {
        positions[i * 3 + 1] += vel[i * 3 + 1] * dt * (blizzard ? 2.2 : 1);
        positions[i * 3] += Math.sin(simTime * 0.8 + i) * dt * 1.5;
        if (positions[i * 3 + 1] < 0) {
          positions[i * 3 + 1] = 120 + rng() * 40;
          positions[i * 3] = planePos.x + (rng() - 0.5) * range * 2;
          positions[i * 3 + 2] = planePos.z + (rng() - 0.5) * range * 2;
        }
        if (Math.abs(positions[i * 3] - planePos.x) > range) positions[i * 3] = planePos.x + (rng() - 0.5) * range * 2;
        if (Math.abs(positions[i * 3 + 2] - planePos.z) > range) positions[i * 3 + 2] = planePos.z + (rng() - 0.5) * range * 2;
      }
      // bursts and contrails: integrate, fade, retire
      for (let i = snowCount; i < MAX; i++) {
        if (life[i] <= 0) { positions[i * 3 + 1] = -100; continue; }
        life[i] -= dt;
        positions[i * 3] += vel[i * 3] * dt;
        positions[i * 3 + 1] += vel[i * 3 + 1] * dt;
        positions[i * 3 + 2] += vel[i * 3 + 2] * dt;
        if (kind[i] === 2) vel[i * 3 + 1] -= 6 * dt;
        if (kind[i] === 1) sizes[i] = Math.min(9, sizes[i] + dt * 6);
        if (life[i] <= 0) positions[i * 3 + 1] = -100;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
      geo.attributes.size.needsUpdate = true;
    },
  };
}
