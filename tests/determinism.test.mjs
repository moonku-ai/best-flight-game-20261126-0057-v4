// TDD tests for Aurora Mail v4 sim (written BEFORE sim.js — red first).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mulberry32, WORLD, createSim, stepSim, autopilot, runSortie,
} from '../game/src/sim.js';

const DT = 1 / 60;

function stepN(state, input, n) {
  for (let i = 0; i < n; i++) stepSim(state, input, DT);
  return state;
}

describe('rng', () => {
  it('mulberry32 is deterministic for the same seed', () => {
    const a = mulberry32(7); const b = mulberry32(7);
    for (let i = 0; i < 20; i++) assert.equal(a(), b());
    const c = mulberry32(8);
    assert.notEqual(a(), c());
  });
});

describe('world', () => {
  it('has 8 gates, 3 stations, 10 buoys, 2 runways', () => {
    assert.equal(WORLD.gates.length, 8);
    assert.equal(WORLD.stations.length, 3);
    assert.equal(WORLD.buoys.length, 10);
    assert.equal(WORLD.runways.length, 2);
  });
  it('gates and buoys are reachable: consecutive lateral jumps under 200m', () => {
    let px = 0;
    for (const g of WORLD.gates) { assert.ok(Math.abs(g.x - px) <= 200, `gate ${g.id}`); px = g.x; }
    px = 0;
    for (const b of WORLD.buoys) { assert.ok(Math.abs(b.x - px) <= 120, `buoy ${b.id}`); px = b.x; }
  });
});

describe('takeoff', () => {
  it('lifts off within 25s at full throttle', () => {
    const s = createSim(7);
    stepN(s, { pitch: 0.4, bank: 0, throttle: 1, airbrake: false, drop: false }, 25 * 60);
    assert.equal(s.airborne, true);
    assert.ok(s.y > 10, `y=${s.y}`);
  });
});

describe('gates', () => {
  it('flying through a gate scores 100 and advances', () => {
    const s = createSim(7);
    s.stage = 1; s.airborne = true;
    const g = WORLD.gates[0];
    s.x = g.x; s.y = g.y; s.z = g.z + 30; s.heading = 0; s.speed = 55;
    stepN(s, { pitch: 0, bank: 0, throttle: 0.7, airbrake: false, drop: false }, 60);
    assert.equal(s.gatesPassed, 1);
    assert.ok(s.score >= 100, `score=${s.score}`);
  });
});

describe('drops', () => {
  it('ballistic release at the predicted point lands within 15m of the station', () => {
    const s = createSim(7);
    s.stage = 2; s.airborne = true;
    const st = WORLD.stations[0];
    // approach from the south, level, 120m up, 50 m/s north
    s.x = st.x; s.y = 120; s.z = st.z + 400; s.heading = 0; s.speed = 50;
    let released = false;
    for (let i = 0; i < 60 * 12 && s.crates.length + s.dropsDone < 1; i++) {
      const inp = autopilot(s);
      stepSim(s, inp, DT);
      if (s.crates.length > 0) released = true;
    }
    assert.equal(released, true);
    // let the crate land
    stepN(s, { pitch: 0, bank: 0, throttle: 0.7, airbrake: false, drop: false }, 60 * 8);
    assert.equal(s.dropsDone, 1);
    assert.ok(s.dropErrors[0] <= 15, `drop error=${s.dropErrors[0]}`);
  });
});

describe('slalom', () => {
  it('flying through a buoy scores 50', () => {
    const s = createSim(7);
    s.stage = 3; s.airborne = true;
    const b = WORLD.buoys[0];
    s.x = b.x; s.y = b.y; s.z = b.z + 30; s.heading = 0; s.speed = 50;
    stepN(s, { pitch: 0, bank: 0, throttle: 0.7, airbrake: false, drop: false }, 60);
    assert.equal(s.buoysPassed, 1);
    assert.ok(s.score >= 50);
  });
});

describe('rescue', () => {
  it('touchdown on the floe picks up the scientist and takes off again', () => {
    const s = createSim(7);
    s.stage = 4; s.airborne = true;
    const f = WORLD.rescueFloe;
    s.x = f.x; s.y = 30; s.z = f.z + 500; s.heading = 0; s.speed = 40;
    for (let i = 0; i < 60 * 40 && s.stage === 4; i++) stepSim(s, autopilot(s), DT);
    assert.equal(s.rescued, true, `stage=${s.stage} score=${s.score}`);
    assert.equal(s.stage, 5);
  });
});

describe('blizzard', () => {
  it('crossing the storm band scores and advances the stage', () => {
    const s = createSim(7);
    s.stage = 5; s.airborne = true;
    s.x = 0; s.y = 120; s.z = WORLD.storm.z0 + 100; s.heading = 0; s.speed = 55;
    for (let i = 0; i < 60 * 30 && s.stage === 5; i++) stepSim(s, autopilot(s), DT);
    assert.equal(s.stage, 6);
    assert.ok(s.score >= 100, `score=${s.score}`);
  });
});

describe('landing', () => {
  it('gentle touchdown on runway B lands with bonus above 150', () => {
    const s = createSim(7);
    s.stage = 6; s.airborne = true;
    const r = WORLD.runways[1];
    s.x = r.x; s.y = 40; s.z = r.z + 500; s.heading = 0; s.speed = 38;
    for (let i = 0; i < 60 * 40 && !s.landed; i++) stepSim(s, autopilot(s), DT);
    assert.equal(s.landed, true);
    assert.ok(s.landingBonus >= 150, `landing bonus=${s.landingBonus}`);
  });
  it('diving into the sea crashes the sortie', () => {
    const s = createSim(7);
    s.stage = 1; s.airborne = true;
    s.x = 0; s.y = 100; s.z = -500; s.heading = 0; s.speed = 55;
    stepN(s, { pitch: -1, bank: 0, throttle: 0.7, airbrake: false, drop: false }, 60 * 20);
    assert.equal(s.crashed, true);
  });
  it('landing early at runway B before the stages scores nothing', () => {
    const s = createSim(7);
    s.stage = 1; s.airborne = true;
    const r = WORLD.runways[1];
    s.x = r.x; s.y = 30; s.z = r.z + 400; s.heading = 0; s.speed = 36;
    for (let i = 0; i < 60 * 30 && !s.crashed; i++) stepSim(s, autopilot(s), DT);
    // autopilot in stage 1 heads for gates, not the runway; force a landing instead
    const s2 = createSim(7);
    s2.stage = 1; s2.airborne = true;
    s2.x = r.x; s2.y = 5; s2.z = r.z + 60; s2.heading = 0; s2.speed = 30;
    stepN(s2, { pitch: -0.2, bank: 0, throttle: 0.3, airbrake: false, drop: false }, 60 * 10);
    assert.equal(s2.landed, false);
    assert.equal(s2.score, 0);
  });
});

describe('full sortie', () => {
  it('autopilot completes the whole sortie with score clearly above the v3 bar 2919', () => {
    const r = runSortie(7);
    assert.equal(r.landed, true, `crashed=${r.crashed} stage=${r.stage} score=${r.score}`);
    assert.equal(r.gates, 8);
    assert.equal(r.drops, 3);
    assert.equal(r.buoys, 10);
    assert.equal(r.rescued, true);
    assert.equal(r.damage, 0);
    assert.ok(r.fuel > 0, `fuel=${r.fuel}`);
    assert.ok(r.score > 3300, `score=${r.score} (bar v3 2919)`);
  });
  it('two runs with the same seed are bit-identical', () => {
    const a = runSortie(7); const b = runSortie(7);
    assert.equal(a.score, b.score);
    assert.equal(a.time, b.time);
    assert.equal(a.fuel, b.fuel);
  });
});
