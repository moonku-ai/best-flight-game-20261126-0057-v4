// stageShot: drive a fresh sim with the autopilot until a pose condition holds,
// then hand the frozen state to main.js for a screenshot pose.
// Poses: start (on runway A), play (mid gate run), drop (crate in the air),
// rescue (parked on the floe, pickup running), storm (inside the blizzard),
// end (landed at Base Utara). Pure sim, no DOM, no three.js.
import { createSim, stepSim, autopilot, WORLD } from './sim.js';

const DT = 1 / 60;
const MAX_STEPS = 600 * 60;

export const POSES = ['start', 'play', 'drop', 'rescue', 'storm', 'end'];

function driveUntil(seed, test) {
  const sim = createSim(seed);
  let steps = 0;
  while (steps < MAX_STEPS) {
    if (test(sim)) return { sim, steps };
    stepSim(sim, autopilot(sim), DT);
    steps += 1;
    if (sim.landed || sim.crashed) break;
  }
  return { sim, steps, reached: test(sim) };
}

export function stageShot(pose, seed = 7) {
  switch (pose) {
    case 'start': {
      const sim = createSim(seed);
      return { sim, steps: 0, pose, reached: true };
    }
    case 'play': {
      // mid gate run: airborne, at least 2 gates down, still in stage 1
      const r = driveUntil(seed, (s) => s.airborne && s.stage === 1 && s.gatesPassed >= 2);
      return { ...r, pose };
    }
    case 'drop': {
      // a crate is falling toward a station (stage 2, crate in the air)
      const r = driveUntil(seed, (s) => s.stage === 2 && s.crates.length > 0);
      return { ...r, pose };
    }
    case 'rescue': {
      // parked on the rescue floe while the pickup timer runs
      const r = driveUntil(seed, (s) => s.stage === 4 && !s.airborne && s.grounded === 'floe');
      return { ...r, pose };
    }
    case 'storm': {
      // inside the blizzard band, stage 5
      const r = driveUntil(seed, (s) => s.stage === 5 && s.inStorm);
      return { ...r, pose };
    }
    case 'end': {
      // full sortie landed at Base Utara
      const r = driveUntil(seed, (s) => s.landed);
      return { ...r, pose };
    }
    default: {
      const sim = createSim(seed);
      return { sim, steps: 0, pose: 'start', reached: true };
    }
  }
}

export { WORLD };
