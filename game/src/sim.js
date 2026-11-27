// Aurora Mail: Polar Night Run — pure simulation (no DOM, no three.js).
// Deterministic: mulberry32 seed, fixed 1/60 s steps, no Date.now.
// North is -z; heading 0 faces north. forward = (sin h, 0, -cos h).

import { mulberry32 } from './rng.js';

export { mulberry32 } from './rng.js';

const G = 9.81;
const DT = 1 / 60;

function gate(x, y, z, id) { return { id, x, y, z }; }

export const WORLD = {
  runways: [
    { id: 'A', x: 0, z: 0, len: 300, halfWidth: 15, label: 'Base Selatan' },
    { id: 'B', x: 0, z: -7300, len: 300, halfWidth: 15, label: 'Base Utara' },
  ],
  gates: [
    gate(0, 100, -350, 1), gate(80, 110, -550, 2), gate(-60, 95, -750, 3),
    gate(100, 120, -950, 4), gate(-90, 100, -1150, 5), gate(60, 115, -1350, 6),
    gate(-40, 105, -1550, 7), gate(0, 110, -1750, 8),
  ],
  stations: [
    { id: 'S1', x: 0, z: -2300, label: 'Stasiun Aurora' },
    { id: 'S2', x: 60, z: -3000, label: 'Stasiun Es Biru' },
    { id: 'S3', x: -60, z: -3700, label: 'Stasiun Fajar' },
  ],
  buoys: [
    { id: 1, x: 30, y: 90, z: -4000 }, { id: 2, x: -30, y: 90, z: -4200 },
    { id: 3, x: 30, y: 90, z: -4400 }, { id: 4, x: -30, y: 90, z: -4600 },
    { id: 5, x: 30, y: 90, z: -4800 }, { id: 6, x: -30, y: 90, z: -5000 },
    { id: 7, x: 30, y: 90, z: -5200 }, { id: 8, x: -30, y: 90, z: -5400 },
    { id: 9, x: 30, y: 90, z: -5600 }, { id: 10, x: -30, y: 90, z: -5800 },
  ],
  rescueFloe: { x: 150, z: -6100, radius: 40, label: 'Floe Penyelamatan' },
  storm: { z0: -6350, z1: -6650, label: 'Pita Badai Salju' },
  icebergs: [
    { x: -260, z: -450, r: 30, h: 55 }, { x: 280, z: -850, r: 40, h: 80 },
    { x: -270, z: -1250, r: 35, h: 60 }, { x: 260, z: -1650, r: 28, h: 45 },
    { x: -450, z: -2300, r: 38, h: 70 }, { x: 420, z: -3000, r: 32, h: 50 },
    { x: -320, z: -3700, r: 42, h: 85 }, { x: 180, z: -4300, r: 30, h: 55 },
    { x: -190, z: -4900, r: 36, h: 65 }, { x: 185, z: -5500, r: 30, h: 48 },
    { x: 350, z: -6100, r: 34, h: 60 }, { x: -60, z: -6250, r: 28, h: 42 },
    { x: 300, z: -6500, r: 40, h: 75 }, { x: -310, z: -6550, r: 33, h: 58 },
    { x: 240, z: -6900, r: 30, h: 50 }, { x: -260, z: -7050, r: 36, h: 62 },
  ],
};

export const SCORING = { gate: 100, dropMax: 150, buoy: 50, rescue: 250, storm: 100, landingMax: 200 };

export function createSim(seed = 7) {
  return {
    seed, rng: mulberry32(seed),
    x: 0, y: 0, z: 0, heading: 0, speed: 0, vy: 0,
    pitch: 0, bank: 0, throttle: 0,
    fuel: 130, damage: 0,
    airborne: false, grounded: 'runway',
    stage: 0, time: 0,
    score: 0, combo: 1, comboMax: 1, events: 0,
    gatesPassed: 0, buoysPassed: 0, dropsDone: 0, dropErrors: [],
    cargo: 3, crates: [], rescued: false, landed: false, landingBonus: 0,
    crashed: false, crashReason: '', pickupTimer: 0,
    inStorm: false, dropHeld: false,
    ap: { dropPhase: 'approach' },
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}
function dist2d(ax, az, bx, bz) { return Math.hypot(ax - bx, az - bz); }

function scoreEvent(s, base) {
  const gained = Math.round(base * s.combo);
  s.score += gained;
  s.events += 1;
  s.combo = Math.min(3, s.combo + 0.1);
  if (s.combo > s.comboMax) s.comboMax = s.combo;
  return gained;
}

function crash(s, reason) {
  s.crashed = true; s.crashReason = reason; s.damage = 100;
}

export function stepSim(s, input, dt = DT) {
  if (s.crashed || s.landed) return s;
  s.time += dt;

  const throttle = s.fuel <= 0 ? 0 : clamp(input.throttle ?? 0, 0, 1);
  const pitchIn = clamp(input.pitch ?? 0, -1, 1);
  const bankIn = clamp(input.bank ?? 0, -1, 1);
  const airbrake = !!input.airbrake;
  s.throttle = throttle; s.pitch = pitchIn; s.bank = bankIn;

  // --- ground roll (runway A start, or rescue floe) ---
  if (!s.airborne) {
    let targetSpeed = 18 + throttle * 60;
    if (s.grounded === 'floe') {
      // parked for pickup: roll to a stop, then wait
      if (s.pickupTimer > 0) {
        s.speed = Math.max(0, s.speed - 25 * dt);
        s.pickupTimer -= dt;
        if (s.pickupTimer <= 0 && !s.rescued) {
          s.rescued = true;
          scoreEvent(s, SCORING.rescue);
          s.stage = 5;
        }
        return s;
      }
      targetSpeed = 18 + throttle * 60;
    }
    s.speed += (targetSpeed - s.speed) * Math.min(1, 0.35 * dt);
    s.x += Math.sin(s.heading) * s.speed * dt;
    s.z += -Math.cos(s.heading) * s.speed * dt;
    s.fuel = Math.max(0, s.fuel - (0.08 + 0.22 * throttle) * dt);
    if (s.speed > 32 && pitchIn > 0.05) {
      s.airborne = true; s.grounded = null; s.y = 0.5;
      if (s.stage === 0) s.stage = 1;
    }
    return s;
  }

  // --- flight ---
  const pitchAngle = pitchIn * 0.4;
  const bankAngle = bankIn * 0.8;
  s.heading = wrapAngle(s.heading + bankAngle * 0.5 * dt);
  let targetSpeed = 18 + throttle * 60;
  if (airbrake) targetSpeed -= 12;
  targetSpeed -= Math.sin(pitchAngle) * 12;
  s.speed += (targetSpeed - s.speed) * Math.min(1, 0.35 * dt);
  s.vy = s.speed * Math.sin(pitchAngle);
  if (s.speed < 24) s.vy -= (24 - s.speed) * 0.35; // stall sink
  s.y += s.vy * dt;
  s.x += Math.sin(s.heading) * s.speed * dt;
  s.z += -Math.cos(s.heading) * s.speed * dt;
  s.fuel = Math.max(0, s.fuel - (0.08 + 0.22 * throttle) * dt);

  // storm turbulence (deterministic noise from the seeded rng)
  s.inStorm = s.z < WORLD.storm.z0 && s.z > WORLD.storm.z1;
  if (s.inStorm) {
    s.heading += (s.rng() - 0.5) * 0.02;
    s.y += (s.rng() - 0.5) * 0.4;
    s.vy += (s.rng() - 0.5) * 0.8;
  }

  // iceberg collision
  for (const b of WORLD.icebergs) {
    if (s.y < b.h && dist2d(s.x, s.z, b.x, b.z) < b.r + 8) { crash(s, 'iceberg'); return s; }
  }

  // --- crates (supply drops) ---
  for (const c of s.crates) {
    c.vy -= G * dt;
    c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
  }
  for (let i = s.crates.length - 1; i >= 0; i--) {
    const c = s.crates[i];
    if (c.y <= 0) {
      s.crates.splice(i, 1);
      const st = WORLD.stations[s.dropsDone];
      const err = st ? dist2d(c.x, c.z, st.x, st.z) : 999;
      s.dropErrors.push(Math.round(err * 10) / 10);
      const base = err <= 15 ? SCORING.dropMax
        : err >= 60 ? 0 : Math.round(SCORING.dropMax * (1 - (err - 15) / 45));
      scoreEvent(s, base);
      s.dropsDone += 1;
      if (s.dropsDone >= WORLD.stations.length && s.stage === 2) s.stage = 3;
    }
  }

  // drop release (edge triggered, one crate in the air at a time)
  if (input.drop && !s.dropHeld && s.stage === 2 && s.cargo > 0 && s.crates.length === 0) {
    s.crates.push({
      x: s.x, y: s.y, z: s.z,
      vx: Math.sin(s.heading) * s.speed, vy: s.vy, vz: -Math.cos(s.heading) * s.speed,
    });
    s.cargo -= 1;
  }
  s.dropHeld = !!input.drop;

  // --- stage events ---
  if (s.stage === 1 && s.gatesPassed < WORLD.gates.length) {
    const g = WORLD.gates[s.gatesPassed];
    if (dist2d(s.x, s.z, g.x, g.z) < 24 && Math.abs(s.y - g.y) < 24) {
      s.gatesPassed += 1;
      scoreEvent(s, SCORING.gate);
      if (s.gatesPassed >= WORLD.gates.length) s.stage = 2;
    }
  }
  if (s.stage === 3 && s.buoysPassed < WORLD.buoys.length) {
    const b = WORLD.buoys[s.buoysPassed];
    if (dist2d(s.x, s.z, b.x, b.z) < 18 && Math.abs(s.y - b.y) < 20) {
      s.buoysPassed += 1;
      scoreEvent(s, SCORING.buoy);
      if (s.buoysPassed >= WORLD.buoys.length) s.stage = 4;
    }
  }
  if (s.stage === 5 && s.z < WORLD.storm.z1) {
    scoreEvent(s, SCORING.storm);
    s.stage = 6;
  }

  // --- ground contact ---
  if (s.y <= 0.5) {
    const rB = WORLD.runways[1];
    const f = WORLD.rescueFloe;
    const onRunwayB = Math.abs(s.x - rB.x) < rB.halfWidth && Math.abs(s.z - rB.z) < rB.len / 2;
    const onFloe = dist2d(s.x, s.z, f.x, f.z) < f.radius;
    if (s.vy < -6) { crash(s, 'hard impact'); return s; }
    if (s.stage === 4 && onFloe && s.speed < 48) {
      s.airborne = false; s.grounded = 'floe'; s.y = 0; s.pickupTimer = 2.5;
      return s;
    }
    if (s.stage === 6 && onRunwayB && s.speed < 48) {
      const bonus = Math.max(50, Math.round(
        SCORING.landingMax - Math.abs(s.vy) * 12 - Math.abs(s.x - rB.x) * 2 - Math.max(0, s.speed - 40) * 3));
      s.landingBonus = bonus;
      scoreEvent(s, bonus);
      s.landed = true; s.airborne = false; s.grounded = 'runway'; s.y = 0;
      return s;
    }
    if (s.vy < -4) { // rough touch on ice: damage and bounce, keep flying
      s.damage = Math.min(100, s.damage + 20);
      s.y = 3; s.vy = 2;
      return s;
    }
    crash(s, 'terrain');
    return s;
  }
  return s;
}

// --- autopilot: pure function of state ---
// Pitch is set from a desired vertical speed (stable: vy follows pitch directly
// in this model, so a vy-feedback term would oscillate step to step).
function steer(s, tx, ty, tz, speedTarget) {
  const dx = tx - s.x, dz = tz - s.z;
  const desired = Math.atan2(dx, -dz);
  const err = wrapAngle(desired - s.heading);
  const bank = clamp(err * 1.8, -1, 1);
  const vyDes = clamp((ty - s.y) * 0.5, -6, 8);
  const pitch = clamp(Math.asin(clamp(vyDes / Math.max(20, s.speed), -0.9, 0.9)) / 0.4, -1, 1);
  let throttle = 0.7;
  if (s.speed < speedTarget - 3) throttle = 1;
  else if (s.speed > speedTarget + 3) throttle = 0.35;
  return { pitch, bank, throttle, airbrake: false, drop: false };
}

export function autopilot(s) {
  if (s.crashed || s.landed) return { pitch: 0, bank: 0, throttle: 0, airbrake: false, drop: false };
  if (!s.airborne) {
    // parked on the floe while the pickup runs: stay put
    if (s.grounded === 'floe' && s.stage === 4) return { pitch: 0, bank: 0, throttle: 0, airbrake: false, drop: false };
    // otherwise this is a takeoff roll (runway A, or the floe after the pickup)
    return { pitch: s.speed > 25 ? 0.35 : 0.1, bank: 0, throttle: 1, airbrake: false, drop: false };
  }
  switch (s.stage) {
    case 1: {
      let gi = s.gatesPassed;
      let g = WORLD.gates[gi];
      if (g && dist2d(s.x, s.z, g.x, g.z) < 90 && gi + 1 < WORLD.gates.length) g = WORLD.gates[gi + 1];
      if (!g) return steer(s, 0, 110, -1900, 55);
      return steer(s, g.x, g.y, g.z, 55);
    }
    case 2: {
      const st = WORLD.stations[s.dropsDone];
      if (!st) return steer(s, 0, 90, -3100, 55);
      if (s.ap.dropStation !== s.dropsDone) { s.ap.dropStation = s.dropsDone; s.ap.dropPhase = 'approach'; }
      const northErr = Math.abs(wrapAngle(0 - s.heading));
      if (s.ap.dropPhase === 'approach') {
        // fly south of the station, roughly aligned, heading north; no need to hit a point
        const out = steer(s, st.x, 120, st.z + 600, 50);
        if (s.z > st.z + 150 && northErr < 0.9 && Math.abs(s.x - st.x) < 350) s.ap.dropPhase = 'run';
        return out;
      }
      // run: line-follow the station's x northward (converges without orbiting a point)
      const desired = clamp((st.x - s.x) * 0.01, -0.6, 0.6);
      const bank = clamp(wrapAngle(desired - s.heading) * 1.8, -1, 1);
      const vyDes = clamp((120 - s.y) * 0.5, -10, 10);
      const pitch = clamp(Math.asin(clamp(vyDes / Math.max(20, s.speed), -0.9, 0.9)) / 0.4, -1, 1);
      const out = {
        pitch, bank,
        throttle: s.speed < 45 ? 1 : s.speed > 51 ? 0.35 : 0.7,
        airbrake: false, drop: false,
      };
      const vy0 = s.vy;
      const t = (vy0 + Math.sqrt(vy0 * vy0 + 2 * G * s.y)) / G;
      const ix = s.x + Math.sin(s.heading) * s.speed * t;
      const iz = s.z - Math.cos(s.heading) * s.speed * t;
      if (dist2d(ix, iz, st.x, st.z) < 15 && s.crates.length === 0 && s.cargo > 0) out.drop = true;
      if (s.z < st.z - 150) s.ap.dropPhase = 'approach';
      return out;
    }
    case 3: {
      let bi = s.buoysPassed;
      let b = WORLD.buoys[bi];
      if (b && dist2d(s.x, s.z, b.x, b.z) < 70 && bi + 1 < WORLD.buoys.length) b = WORLD.buoys[bi + 1];
      if (!b) return steer(s, WORLD.rescueFloe.x, 90, WORLD.rescueFloe.z + 400, 50);
      return steer(s, b.x, b.y, b.z, 50);
    }
    case 4: {
      const f = WORLD.rescueFloe;
      const d = dist2d(s.x, s.z, f.x, f.z);
      if (s.ap.rescuePhase !== 'final') {
        // approach: fly to a point 500m south of the floe at 60m; switch to final
        // only once low and roughly aligned heading north (a high, off-line entry
        // cannot lose enough height before the floe)
        const out = steer(s, f.x, 60, f.z + 500, 45);
        const northErr = Math.abs(wrapAngle(0 - s.heading));
        if (s.y < 75 && northErr < 1.2 && (dist2d(s.x, s.z, f.x, f.z + 500) < 180
          || (s.z > f.z + 200 && Math.abs(s.x - f.x) < 80))) s.ap.rescuePhase = 'final';
        return out;
      }
      // final: glide down to the floe centre, then sink at the rate that puts
      // the wheels down 30m short of the centre (inside the 40m floe radius)
      const dz = s.z - f.z; // positive = south of the floe centre
      const glide = dz > 0 ? clamp(dz * 0.10, 0, 60) : 0;
      const out = steer(s, f.x, glide, f.z, 34);
      if (dz < 200 && dz > -200) {
        // aim to touch down 30m short of the centre; past the aim point, put it down now
        let vyDes = dz > 30
          ? clamp(-s.y * s.speed / Math.max(30, dz - 30), -12, -1)
          : -3.5;
        if (s.y < 8) vyDes = Math.max(vyDes, -5);
        out.pitch = clamp(Math.asin(clamp(vyDes / Math.max(20, s.speed), -0.9, 0.9)) / 0.4, -1, 1);
      }
      out.throttle = s.speed > 36 ? 0.3 : 0.6;
      return out;
    }
    case 5: {
      return steer(s, 0, 130, WORLD.storm.z1 - 200, 55);
    }
    case 6: {
      const r = WORLD.runways[1];
      const dz = s.z - r.z; // positive = south of the runway centre
      const glide = dz > 0 ? clamp(dz * 0.10, 0, 80) : 0;
      const out = steer(s, r.x, glide, r.z, 34);
      if (dz > 200) {
        // long final from storm altitude: descend firmly (steer's -6 clamp is too shallow)
        const vyDes = clamp((glide - s.y) * 0.5, -12, 8);
        out.pitch = clamp(Math.asin(clamp(vyDes / Math.max(20, s.speed), -0.9, 0.9)) / 0.4, -1, 1);
      } else if (dz < 200 && dz > -200) {
        let vyDes = dz > 30
          ? clamp(-s.y * s.speed / Math.max(30, dz - 30), -12, -1)
          : -3.5;
        if (s.y < 8) vyDes = Math.max(vyDes, -5);
        out.pitch = clamp(Math.asin(clamp(vyDes / Math.max(20, s.speed), -0.9, 0.9)) / 0.4, -1, 1);
      }
      return out;
    }
    default:
      return steer(s, 0, 110, -500, 55);
  }
}

export function runSortie(seed = 7) {
  const s = createSim(seed);
  const maxSteps = 600 * 60;
  for (let i = 0; i < maxSteps; i++) {
    stepSim(s, autopilot(s), DT);
    if (s.landed || s.crashed) break;
  }
  return {
    score: s.score, time: Math.round(s.time * 10) / 10, fuel: Math.round(s.fuel * 10) / 10,
    damage: s.damage, gates: s.gatesPassed, drops: s.dropsDone, buoys: s.buoysPassed,
    rescued: s.rescued, landed: s.landed, crashed: s.crashed, crashReason: s.crashReason,
    stage: s.stage, comboMax: Math.round(s.comboMax * 10) / 10,
    dropErrors: s.dropErrors, landingBonus: s.landingBonus,
  };
}
