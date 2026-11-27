// Terrain: ice runways, aurora gates, buoys, research stations, rescue floe, icebergs.
// All geometry is procedural; positions come from the sim's WORLD so the render
// can never drift from the rules.
import * as THREE from 'three';
import { WORLD } from './sim.js';
import { mulberry32 } from './rng.js';

function lambert(color, emissive, intensity) {
  return new THREE.MeshLambertMaterial({ color, emissive: emissive ?? 0x000000, emissiveIntensity: intensity ?? 1 });
}

function makeRunway(def) {
  const group = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(def.halfWidth * 2, 0.6, def.len),
    lambert(0x1a2436),
  );
  strip.position.set(def.x, 0.3, def.z);
  group.add(strip);
  const lineMat = lambert(0xffb454, 0xffb454, 0.9);
  for (let i = -2; i <= 2; i++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 14), lineMat);
    dash.position.set(def.x, 0.7, def.z + i * 55);
    group.add(dash);
  }
  const edgeMat = lambert(0xffb454, 0xffb454, 1.6);
  for (let i = 0; i <= 10; i++) {
    for (const side of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), edgeMat);
      lamp.position.set(def.x + side * (def.halfWidth + 3), 1.2, def.z - def.len / 2 + (i * def.len) / 10);
      group.add(lamp);
    }
  }
  return group;
}

function makeGate(gate) {
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(22, 1.6, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0x5df2a6 }),
  );
  group.add(ring);
  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(22, 0.5, 8, 40),
    new THREE.MeshBasicMaterial({ color: 0xbffff0, transparent: true, opacity: 0.5 }),
  );
  group.add(inner);
  group.position.set(gate.x, gate.y, gate.z);
  return group;
}

function makeBuoy(buoy) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(3, 4, 6, 10),
    lambert(0xff8c42, 0xff8c42, 0.7),
  );
  body.position.y = 3;
  group.add(body);
  const tip = new THREE.Mesh(
    new THREE.SphereGeometry(1.4, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe08a }),
  );
  tip.position.y = 7;
  group.add(tip);
  group.position.set(buoy.x, 0, buoy.z);
  return group;
}

function makeStation(station) {
  const group = new THREE.Group();
  const floe = new THREE.Mesh(
    new THREE.CylinderGeometry(55, 60, 0.4, 24),
    lambert(0xcfdde8),
  );
  floe.position.y = 0.2;
  group.add(floe);
  const hutMat = lambert(0x2b3a55);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffc46b });
  const rng = mulberry32(station.z * 7 + 13);
  for (let i = 0; i < 3; i++) {
    const hut = new THREE.Mesh(new THREE.BoxGeometry(12 + rng() * 6, 5, 8), hutMat);
    hut.position.set((rng() - 0.5) * 50, 2.9, (rng() - 0.5) * 50);
    hut.rotation.y = rng() * Math.PI;
    group.add(hut);
    const win = new THREE.Mesh(new THREE.BoxGeometry(6, 1.6, 0.3), winMat);
    win.position.set(hut.position.x, 3.4, hut.position.z + 4.1);
    win.rotation.y = hut.rotation.y;
    group.add(win);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 22, 6), lambert(0x8a97a8));
  mast.position.set(20, 11.4, -15);
  group.add(mast);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff5566 }));
  beacon.position.set(20, 23.4, -15);
  group.add(beacon);
  group.position.set(station.x, 0, station.z);
  return group;
}

function makeRescueFloe() {
  const f = WORLD.rescueFloe;
  const group = new THREE.Group();
  const floe = new THREE.Mesh(
    new THREE.CylinderGeometry(f.radius, f.radius + 6, 0.4, 28),
    lambert(0xdfe9f2),
  );
  floe.position.y = 0.2;
  group.add(floe);
  // stranded scientist: small figure with a lamp
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 2.2, 4, 8), lambert(0xff6b35));
  body.position.set(6, 2.6, 4);
  group.add(body);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  lamp.position.set(6, 5.6, 4);
  group.add(lamp);
  const tent = new THREE.Mesh(new THREE.ConeGeometry(5, 4, 4), lambert(0x2dd4bf));
  tent.position.set(-10, 2.4, -8);
  tent.rotation.y = Math.PI / 4;
  group.add(tent);
  group.position.set(f.x, 0, f.z);
  return group;
}

function makeIcebergs() {
  const group = new THREE.Group();
  const rng = mulberry32(20261126);
  const geoBase = new THREE.IcosahedronGeometry(1, 1);
  for (const b of WORLD.icebergs) {
    const geo = geoBase.clone();
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const s = 0.75 + rng() * 0.6;
      pos.setXYZ(i, pos.getX(i) * s, pos.getY(i) * s * 0.9, pos.getZ(i) * s);
    }
    geo.computeVertexNormals();
    const berg = new THREE.Mesh(
      geo,
      new THREE.MeshLambertMaterial({ color: 0xbdd7e8, flatShading: true }),
    );
    berg.scale.set(b.r, b.h, b.r);
    berg.position.set(b.x, b.h * 0.25, b.z);
    berg.rotation.y = rng() * Math.PI * 2;
    group.add(berg);
  }
  return group;
}

export function createTerrain() {
  const group = new THREE.Group();
  for (const r of WORLD.runways) group.add(makeRunway(r));
  const gates = WORLD.gates.map((g) => {
    const gate = makeGate(g);
    group.add(gate);
    return gate;
  });
  const buoys = WORLD.buoys.map((b) => {
    const buoy = makeBuoy(b);
    group.add(buoy);
    return buoy;
  });
  for (const st of WORLD.stations) group.add(makeStation(st));
  group.add(makeRescueFloe());
  group.add(makeIcebergs());
  // a few low snow dunes near the southern base for terrain readability
  const rng = mulberry32(99);
  const duneMat = lambert(0xaebfd0);
  for (let i = 0; i < 14; i++) {
    const dune = new THREE.Mesh(new THREE.SphereGeometry(30 + rng() * 40, 12, 8), duneMat);
    dune.scale.y = 0.18;
    const side = rng() > 0.5 ? 1 : -1;
    dune.position.set(side * (350 + rng() * 500), 0, -rng() * 7000);
    group.add(dune);
  }
  return {
    group,
    update(time, sim) {
      // buoys bob gently; gates pulse when they are the next one
      for (let i = 0; i < buoys.length; i++) {
        buoys[i].position.y = Math.sin(time * 0.9 + i * 1.3) * 0.8;
      }
      for (let i = 0; i < gates.length; i++) {
        const next = sim.stage === 1 && sim.gatesPassed === i;
        const s = next ? 1 + Math.sin(time * 4) * 0.08 : 1;
        gates[i].scale.set(s, s, s);
      }
    },
  };
}
