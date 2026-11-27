// Aurora Mail: Polar Night Run — browser boot, fixed-step loop, cameras, events.
// The sim (sim.js) is the single source of truth; this file only renders it.
import * as THREE from 'three';
import { createSim, stepSim, autopilot, WORLD } from './sim.js';
import { stageShot } from './shots.js';
import { createSky } from './sky.js';
import { createSea } from './sea.js';
import { createTerrain } from './terrain.js';
import { createPlane } from './plane.js';
import { createParticles } from './particles.js';
import { createHud } from './hud.js';
import { createSound } from './sound.js';
import { createInput } from './input.js';

const DT = 1 / 60;
const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') ?? 7) || 7;
const shotName = params.get('shot');
const shotMode = !!shotName;

const canvas = document.getElementById('game');
const hud = createHud();
const sound = createSound();
const input = createInput(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1026);
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 14000);
camera.position.set(0, 8, 24);

scene.add(new THREE.AmbientLight(0x4a5a80, 0.85));
const moon = new THREE.DirectionalLight(0xbfd4ff, 1.0);
moon.position.set(300, 500, -200);
scene.add(moon);
const warm = new THREE.PointLight(0xffb454, 0.6, 120);
warm.position.set(0, 20, 0);
scene.add(warm);
// camera fill light: keeps the plane readable from the chase view at night
const fill = new THREE.PointLight(0xffe0b3, 1.1, 70, 1.2);
scene.add(fill);

const sky = createSky();
scene.add(sky.mesh);
const sea = createSea();
scene.add(sea.mesh);
const terrain = createTerrain();
scene.add(terrain.group);
const plane = createPlane();
scene.add(plane.group);
const particles = createParticles();
scene.add(particles.points);

// falling-crate meshes (one per crate the sim can hold in the air)
const crateGeo = new THREE.BoxGeometry(2.2, 1.8, 2.2);
const crateMat = new THREE.MeshLambertMaterial({ color: 0x8a6b3a });
const crateMeshes = [];
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(crateGeo, crateMat);
  m.visible = false;
  scene.add(m);
  crateMeshes.push(m);
}

let sim = createSim(seed);
let paused = false;
let cameraMode = 0; // 0 chase, 1 cockpit, 2 wing
let auto = true; // autopilot flies until the player takes the stick
let shotPose = null;
let prev = snapshot(sim);
let cueStation = -1;
let debugOn = false;
const camPos = new THREE.Vector3(0, 8, 24);
const lookTarget = new THREE.Vector3();

if (shotMode) {
  const staged = stageShot(shotName, seed);
  sim = staged.sim;
  shotPose = staged.pose;
  paused = true; // frozen pose for the screenshot
  auto = true;
  sound.setMuted(true);
  prev = snapshot(sim);
  hud.setStatus(`shot ${shotPose} seed ${seed} steps ${staged.steps} score ${sim.score}`);
} else {
  hud.setStatus('Aurora Mail ready, autopilot on. Press A to take the stick.');
}

function snapshot(s) {
  return {
    score: s.score, stage: s.stage, time: s.time, x: s.x, y: s.y, z: s.z,
    heading: s.heading, speed: s.speed, fuel: s.fuel, gates: s.gatesPassed,
    drops: s.dropsDone, buoys: s.buoysPassed, cargo: s.cargo, rescued: s.rescued,
    landed: s.landed, crashed: s.crashed, crashReason: s.crashReason,
    inStorm: s.inStorm, crates: s.crates.length, damage: s.damage,
    combo: s.combo, events: s.events,
  };
}

function state() {
  return {
    ...snapshot(sim),
    paused, camera: ['chase', 'cockpit', 'wing'][cameraMode],
    camPos: [Math.round(camera.position.x), Math.round(camera.position.y), Math.round(camera.position.z)],
    planePos: [Math.round(sim.x), Math.round(sim.y), Math.round(sim.z)],
    frames,
    autopilot: auto, shot: shotPose, seed,
  };
}

function fireEvents(before, after) {
  if (after.gates > before.gates) {
    const g = WORLD.gates[after.gates - 1];
    if (g) particles.burst(g.x, g.y, g.z, 0.37, 0.95, 0.65, 40, 18);
    sound.play('gate');
    hud.feed(`Gate ${after.gates}/8 cleared, +${Math.round(100 * before.combo)}`);
  }
  if (after.drops > before.drops) {
    const st = WORLD.stations[after.drops - 1];
    if (st) particles.burst(st.x, 4, st.z, 1.0, 0.82, 0.48, 36, 14);
    sound.play('drop');
    hud.feed(`Supply delivered to ${st ? st.label : 'station'}`);
  }
  if (after.buoys > before.buoys) {
    const b = WORLD.buoys[after.buoys - 1];
    if (b) particles.burst(b.x, b.y, b.z, 1.0, 0.55, 0.26, 26, 14);
    hud.feed(`Buoy ${after.buoys}/10`);
  }
  if (after.rescued && !before.rescued) {
    particles.burst(sim.x, sim.y + 4, sim.z, 0.37, 0.95, 0.65, 40, 12);
    sound.play('pickup');
    hud.feed('Scientist aboard, head north through the storm');
  }
  if (after.inStorm && !before.inStorm) {
    particles.setBlizzard(true);
    sound.play('alarm');
    hud.feed('Blizzard ahead, hold heading north');
  }
  if (!after.inStorm && before.inStorm) particles.setBlizzard(false);
  if (after.landed && !before.landed) {
    particles.burst(sim.x, 3, sim.z, 0.9, 0.95, 1.0, 60, 12);
    sound.play('win');
    hud.showCenter('Sortie complete', `Score ${sim.score.toLocaleString('en-US')} in ${Math.round(sim.time)}s, fuel ${Math.round(sim.fuel)} left`, true);
  }
  if (after.crashed && !before.crashed) {
    particles.burst(sim.x, Math.max(2, sim.y), sim.z, 1.0, 0.4, 0.25, 50, 20);
    sound.play('thud');
    hud.showCenter('Crashed', after.crashReason || 'The sortie is over', true);
  }
}

function dropCue() {
  // same ballistic prediction as the autopilot: show the drop window once per station
  if (sim.stage !== 2 || sim.crates.length > 0 || sim.cargo <= 0) return;
  const st = WORLD.stations[sim.dropsDone];
  if (!st) return;
  if (cueStation === sim.dropsDone) return;
  const G = 9.81;
  const vy0 = sim.vy;
  const t = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * sim.y)) / G;
  const ix = sim.x + Math.sin(sim.heading) * sim.speed * t;
  const iz = sim.z - Math.cos(sim.heading) * sim.speed * t;
  if (Math.hypot(ix - st.x, iz - st.z) < 25) {
    cueStation = sim.dropsDone;
    hud.feed(`Drop window open over ${st.label}, press X`);
  }
}

function stepOnce() {
  const manual = input.read(sim);
  let inp;
  if (auto && (Math.abs(manual.pitch) > 0 || Math.abs(manual.bank) > 0)) {
    auto = false; // the player grabbed the stick
    hud.feed('Autopilot off, you have the stick');
    inp = manual;
  } else if (auto) {
    inp = autopilot(sim);
  } else {
    inp = manual;
  }
  const before = snapshot(sim);
  stepSim(sim, inp, DT);
  fireEvents(before, snapshot(sim));
  dropCue();
}

function restart() {
  sim = createSim(seed);
  prev = snapshot(sim);
  cueStation = -1;
  particles.setBlizzard(false);
  input.resetThrottle();
  hud.hideCenter();
  hud.setStatus('Sortie restarted');
}

function syncVisuals(dt) {
  plane.setState(sim);
  const p = plane.group.position;
  sky.setTime(sim.time);
  sea.setTime(sim.time, camera.position);
  terrain.update(sim.time, sim);
  for (let i = 0; i < crateMeshes.length; i++) {
    const c = sim.crates[i];
    if (c) {
      crateMeshes[i].visible = true;
      crateMeshes[i].position.set(c.x, c.y, c.z);
      crateMeshes[i].rotation.y += dt * 0.8;
    } else {
      crateMeshes[i].visible = false;
    }
  }
  if (sim.airborne && sim.speed > 30) {
    const right = { x: Math.cos(sim.heading), z: Math.sin(sim.heading) };
    const fwd = { x: Math.sin(sim.heading), z: -Math.cos(sim.heading) };
    for (const side of [-1, 1]) {
      particles.contrail(
        p.x + right.x * side * 8 + fwd.x * 0.5,
        p.y + 1.5,
        p.z + right.z * side * 8 + fwd.z * 0.5,
      );
    }
  }
  particles.update(dt, p, sim.time);
  warm.position.set(sim.x, 20, sim.z);
  fill.position.copy(camera.position);
  updateCamera(dt);
  hud.update(sim);
  sound.update(sim);
  if (debugOn) {
    document.getElementById('debug').textContent = JSON.stringify(state(), null, 1);
  }
}

function updateCamera(dt) {
  const h = sim.heading;
  const fwd = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
  const right = new THREE.Vector3(Math.cos(h), 0, Math.sin(h));
  const p = plane.group.position;
  if (cameraMode === 0) {
    const desired = new THREE.Vector3().copy(p).addScaledVector(fwd, -24).add(new THREE.Vector3(0, 8, 0));
    const k = 1 - Math.exp(-5 * Math.max(dt, 1 / 120));
    camPos.lerp(desired, k);
    camera.position.copy(camPos);
    lookTarget.copy(p).addScaledVector(fwd, 30).add(new THREE.Vector3(0, 2, 0));
  } else if (cameraMode === 1) {
    camera.position.copy(p).addScaledVector(fwd, 2).add(new THREE.Vector3(0, 1.8, 0));
    camPos.copy(camera.position);
    lookTarget.copy(p).addScaledVector(fwd, 120).add(new THREE.Vector3(0, sim.vy * 2, 0));
  } else {
    const desired = new THREE.Vector3().copy(p).addScaledVector(right, 20).add(new THREE.Vector3(0, 4, 0));
    const k = 1 - Math.exp(-5 * Math.max(dt, 1 / 120));
    camPos.lerp(desired, k);
    camera.position.copy(camPos);
    lookTarget.copy(p);
  }
  camera.lookAt(lookTarget);
}

function pollKeys() {
  if (input.consume('pause')) {
    paused = !paused;
    hud.setStatus(paused ? 'Paused' : 'Flying');
  }
  if (input.consume('restart')) restart();
  if (input.consume('camera')) {
    cameraMode = (cameraMode + 1) % 3;
    hud.feed(`Camera: ${['chase', 'cockpit', 'wing'][cameraMode]}`);
  }
  if (input.consume('autopilot')) {
    auto = !auto;
    hud.feed(auto ? 'Autopilot on' : 'Autopilot off, you have the stick');
  }
  if (input.consume('mute')) {
    sound.setMuted(!sound.muted);
    hud.feed(sound.muted ? 'Sound muted' : 'Sound on');
  }
  if (input.consume('debug')) {
    debugOn = !debugOn;
    document.getElementById('debug').style.display = debugOn ? 'block' : 'none';
  }
}

window.addEventListener('keydown', () => sound.unlock(), { once: true });
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
window.addEventListener('error', (e) => {
  hud.setStatus(`error: ${e.message}`);
});

let last = performance.now();
let acc = 0;
let frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  frames += 1;
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;
  pollKeys();
  if (!paused) {
    acc += dtReal;
    let n = 0;
    while (acc >= DT && n < 8) {
      stepOnce();
      acc -= DT;
      n += 1;
    }
    if (n === 8) acc = 0; // drop backlog rather than spiral
  }
  syncVisuals(dtReal);
  prev = snapshot(sim);
  renderer.render(scene, camera);
}

// debug hooks (guizang pattern): frame-step, state, autopilot control
window.G = {
  step(n = 1) {
    const wasPaused = paused;
    paused = false;
    for (let i = 0; i < n; i++) stepOnce();
    paused = wasPaused;
    syncVisuals(DT);
    renderer.render(scene, camera);
    return state();
  },
  state,
  get sim() { return sim; },
  get autopilot() { return auto; },
  set autopilot(v) { auto = !!v; },
  get paused() { return paused; },
  set paused(v) { paused = !!v; },
  restart,
  get camera() { return ['chase', 'cockpit', 'wing'][cameraMode]; },
  set camera(m) {
    cameraMode = { chase: 0, cockpit: 1, wing: 2 }[m] ?? 0;
    syncVisuals(DT);
    renderer.render(scene, camera);
  },
};

syncVisuals(DT);
renderer.render(scene, camera);
requestAnimationFrame(frame);
