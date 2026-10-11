// Art-directed, deterministic 2D mechanics for the fixed-front illustration.
// Distances are fractions of the uncropped artwork height; time is in seconds.
// rootY measures foot clearance ABOVE the floor, not the body's centre of mass.
// The renderer lowers the pelvis/torso for crouch while keeping both soles fixed.
// Angles are degrees from the original downward sleeve / hanging cloth pose.
// Left shoulder/elbow positive is outward (CSS clockwise); right is negative.
// This is a ballistic jump plus analytic damped secondary motion, not a 3D solver.

export const ENTRANCE_DURATION = 5.4;
export const GREETING_DURATION = 2.8;
export const ENTRANCE_FLIGHT = Object.freeze({
  takeoff: 2.2,
  landing: 3.05,
  apexHeight: .10,
  // y = v0*t - g*t²/2, with y(T) = 0 and y(T/2) = apexHeight.
  gravity: 8 * .10 / (3.05 - 2.2) ** 2,
  initialVelocity: 4 * .10 / (3.05 - 2.2),
});

const clamp01 = value => Math.max(0, Math.min(1, value));
const smooth = value => { const u = clamp01(value); return clamp01(u ** 3 * (10 - 15 * u + 6 * u ** 2)); };
const ramp = (time, start, end) => smooth((time - start) / (end - start));
const mix = (from, to, amount) => from + (to - from) * amount;

function boundedTime(seconds, duration) {
  if (seconds === Infinity) return duration;
  return Number.isFinite(seconds) ? Math.max(0, Math.min(duration, seconds)) : 0;
}

// Quintic joins provide continuous position, velocity and acceleration at the
// pose keys. The jump itself deliberately uses gravity rather than an ease curve.
function track(time, keys) {
  if (time <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [end, value] = keys[i];
    if (time <= end) {
      const [start, previous] = keys[i - 1];
      return mix(previous, value, ramp(time, start, end));
    }
  }
  return keys.at(-1)[1];
}

// Closed-form underdamped response to an impulse: initial displacement zero,
// initial velocity `velocity`. It is independent of frame rate or missed frames.
function springImpulse(time, start, velocity, decay = 3.7, frequency = 10.2) {
  const elapsed = time - start;
  if (elapsed <= 0) return 0;
  return velocity / frequency * Math.exp(-decay * elapsed) * Math.sin(frequency * elapsed);
}

const neutralPose = () => ({
  rootY: 0,
  verticalVelocity: 0,
  grounded: true,
  footContact: 1,
  depthScale: 1,
  crouch: 0,
  armLiftLeft: 0,
  armLiftRight: 0,
  elbowLeft: 0,
  elbowRight: 0,
  wristLeft: 0,
  wristRight: 0,
  headTilt: 0,
  torsoTilt: 0,
  scarfLeft: 0,
  scarfRight: 0,
  coatLeft: 0,
  coatRight: 0,
  handSpread: 0,
  portalOpen: 0,
  portalOpacity: 0,
  reveal: 1,
  shadowScale: 1,
  shadowOpacity: .24,
  phase: 'idle',
});

export function sampleEntrance(seconds) {
  const time = boundedTime(seconds, ENTRANCE_DURATION);
  if (time >= ENTRANCE_DURATION) return neutralPose();
  const pose = neutralPose();
  const { takeoff, landing, gravity, initialVelocity, apexHeight } = ENTRANCE_FLIGHT;
  const airborne = time > takeoff && time < landing;

  if (airborne) {
    const flightTime = time - takeoff;
    pose.rootY = Math.max(0, initialVelocity * flightTime - .5 * gravity * flightTime ** 2);
    pose.verticalVelocity = initialVelocity - gravity * flightTime;
    pose.grounded = false;
    pose.footContact = 0;
  }

  pose.phase = time < .34 ? 'slit' : time < .8 ? 'reach' : time < 1.8 ? 'pull'
    : time < takeoff ? 'anticipation' : time < landing ? 'airborne'
      : time < 3.5 ? 'landing' : 'settle';
  pose.reveal = ramp(time, .24, 1.76);
  pose.depthScale = mix(.68, 1, ramp(time, takeoff, 2.98));
  pose.handSpread = ramp(time, .8, 1.8) * (1 - ramp(time, 2.03, 2.48));
  pose.portalOpen = track(time, [[0, 0], [.34, .035], [.8, .22], [1.8, 1], [2.4, 1], [3.4, 0]]);
  pose.portalOpacity = ramp(time, 0, .25) * (1 - ramp(time, 2.7, 3.48));

  // The feet remain on the floor for the anticipation and impact absorption.
  // Pelvis lowering is separate from world translation, preventing floor sinking.
  pose.crouch = track(time, [
    [0, 0], [1.78, 0], [2.025, .75], [takeoff, 0],
    [2.63, .18], [landing, 0], [3.19, 1], [3.54, .12],
    [3.74, .2], [4.18, .025], [4.7, 0],
  ]);
  pose.armLiftLeft = track(time, [[0, 0], [.34, -8], [.8, -25], [1.8, 45], [2.025, 37], [2.3, 36], [2.76, 29], [3.19, 27], [3.9, 0]]);
  pose.armLiftRight = -track(time, [[0, 0], [.34, -7], [.8, -25], [1.8, 43], [2.025, 36], [2.3, 35], [2.76, 28], [3.19, 26], [3.92, 0]]);
  pose.elbowLeft = track(time, [[0, 0], [.8, 0], [1.8, 15], [2.025, 40], [2.42, 26], [3.05, 16], [3.19, 25], [3.9, 0]]);
  pose.elbowRight = -track(time, [[0, 0], [.8, 0], [1.8, 17], [2.025, 38], [2.42, 25], [3.05, 15], [3.19, 24], [3.92, 0]]);
  pose.wristLeft = 7 * ramp(time, .5, .8) * (1 - ramp(time, 2.03, 2.4));
  pose.wristRight = -pose.wristLeft;
  pose.headTilt = track(time, [[0, 0], [.8, -1.4], [1.8, -2], [2.025, 1.5], [2.42, -1.2], [3.19, 2.1], [3.65, -1], [4.2, 0]]);
  pose.torsoTilt = track(time, [[0, 0], [1.8, -.6], [2.025, .4], [2.42, -.4], [3.19, .7], [3.8, 0]]);

  // Scarf and coat lag the pull release, launch and landing. The scarf responds
  // more freely than the heavier wool coat. A final quiet window returns to the
  // exact original illustration, with no visible snap at the animation boundary.
  const settle = 1 - ramp(time, 4.7, ENTRANCE_DURATION);
  const pullLag = springImpulse(time, 1.78, 46, 4.6, 9.3);
  const launchLag = springImpulse(time, takeoff, -160, 3.2, 9.4);
  const impactLag = springImpulse(time, landing, 185, 3.8, 11.2);
  pose.scarfLeft = (pullLag + launchLag + impactLag) * settle;
  pose.scarfRight = (-pullLag * .76 - springImpulse(time, takeoff + .035, -138, 3.5, 10.4)
    - springImpulse(time, landing + .035, 162, 4.1, 12)) * settle;
  pose.coatLeft = (springImpulse(time, 1.8, 22, 5, 8.2)
    + springImpulse(time, takeoff, -70, 4.2, 8.9)
    + springImpulse(time, landing, 95, 4.8, 9.8)) * settle;
  pose.coatRight = (-springImpulse(time, 1.8, 19, 5.1, 8.7)
    - springImpulse(time, takeoff + .025, -64, 4.5, 9.3)
    - springImpulse(time, landing + .025, 87, 5.1, 10.3)) * settle;

  const heightRatio = pose.rootY / apexHeight;
  pose.shadowScale = mix(1, .73, heightRatio) + pose.crouch * .035;
  pose.shadowOpacity = mix(.24, .09, heightRatio) * ramp(time, .6, 1.8);
  return pose;
}

export function sampleGreeting(seconds) {
  const time = boundedTime(seconds, GREETING_DURATION);
  if (time >= GREETING_DURATION) return neutralPose();
  const pose = neutralPose();
  const raised = ramp(time, .05, .65) * (1 - ramp(time, 1.77, 2.34));
  const waveWindow = ramp(time, .65, .82) * (1 - ramp(time, 1.62, 1.8));
  const wave = Math.sin((time - .65) * Math.PI * 4 / 1.15) * waveWindow;
  pose.phase = time < .65 ? 'raise' : time < 1.8 ? 'wave' : 'settle';
  // Keep the wave beside the face, including the path into and out of it.
  // The shoulder first tucks inward so the partially bent forearm does not
  // sweep out beyond the narrow mobile viewport. The held shoulder is +10°.
  pose.armLiftRight = 10 * raised + 38 * Math.sin(Math.PI * raised);
  pose.elbowRight = -149 * raised + 8 * wave;
  pose.wristRight = 6 * wave;
  pose.armLiftLeft = 2 * raised;
  pose.elbowLeft = 2.5 * raised;
  pose.headTilt = -2.3 * raised;
  pose.torsoTilt = -.55 * raised;
  pose.crouch = .035 * raised;
  const settle = 1 - ramp(time, 2.35, GREETING_DURATION);
  pose.scarfLeft = (springImpulse(time, .1, 9, 4, 9) + springImpulse(time, 1.8, -11, 5, 10)) * settle;
  pose.scarfRight = -.8 * pose.scarfLeft;
  pose.coatLeft = (springImpulse(time, .1, 4, 5, 9) + springImpulse(time, 1.8, -5, 5, 9)) * settle;
  pose.coatRight = -.8 * pose.coatLeft;
  return pose;
}
